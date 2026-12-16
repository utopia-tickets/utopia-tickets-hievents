<?php

declare(strict_types=1);

// Utopia (cambio 0c672c): acuse de entrega de los correos enviados por Brevo (SMTP relay).
// Brevo llama a POST /api/public/webhooks/email-delivery/brevo con «Authorization: Bearer <BREVO_WEBHOOK_SECRET>»
// (o Basic con ese secreto como contraseña). Sin secreto en el .env la ruta responde 404; con secreto y sin
// cabecera válida, 401 y no se toca nada. Rellena email_deliveries por provider_message_id con el repositorio de
// Hi.Events (delivered_at, bounced_at + bounce_type, complained_at, first_opened_at, first_clicked_at).
// Cada evento deja una línea «[utopia-brevo]» en el log del contenedor (stderr) con la categoría, el correo
// enmascarado y «ref» = 12 primeros hex del sha256 del correo en minúsculas, para responder a «no me llegó»
// sin dejar direcciones en claro en el log. Los rebotes y quejas van como WARNING.

namespace HiEvents\Services\Infrastructure\Email\Delivery;

use Carbon\Carbon;
use HiEvents\DomainObjects\Enums\EmailBounceType;
use HiEvents\DomainObjects\Enums\EmailDeliveryEventType;
use HiEvents\Services\Domain\Email\Delivery\DTO\EmailDeliveryEventDTO;
use HiEvents\Services\Domain\Email\Delivery\DTO\EmailDeliveryWebhookDTO;
use Illuminate\Config\Repository;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Throwable;

class BrevoEmailDeliveryWebhookReceiver implements EmailDeliveryWebhookReceiverInterface
{
    private const MAX_EVENTS = 500;

    /** evento de Brevo => [tipo, tipo de rebote] */
    private const EVENTS = [
        'delivered' => [EmailDeliveryEventType::DELIVERED, null],
        'hard_bounce' => [EmailDeliveryEventType::BOUNCED, EmailBounceType::PERMANENT],
        'blocked' => [EmailDeliveryEventType::BOUNCED, EmailBounceType::PERMANENT],
        'invalid_email' => [EmailDeliveryEventType::BOUNCED, EmailBounceType::PERMANENT],
        'soft_bounce' => [EmailDeliveryEventType::BOUNCED, EmailBounceType::TRANSIENT],
        'spam' => [EmailDeliveryEventType::SPAM_COMPLAINT, null],
        'unique_opened' => [EmailDeliveryEventType::OPENED, null],
        'opened' => [EmailDeliveryEventType::OPENED, null],
        'click' => [EmailDeliveryEventType::CLICKED, null],
    ];

    /** Eventos que no cambian la fila pero conviene ver en el log. */
    private const ONLY_LOG = ['error', 'deferred'];

    public function __construct(
        private readonly Repository $config,
    ) {}

    public function isConfigured(): bool
    {
        return $this->secret() !== '';
    }

    public function verify(EmailDeliveryWebhookDTO $webhook): bool
    {
        if (! $this->isConfigured()) {
            return false;
        }

        $authorization = trim($webhook->headers['authorization'] ?? '');

        if (preg_match('/^Bearer\s+(\S+)$/i', $authorization, $m) === 1) {
            return hash_equals($this->secret(), $m[1]);
        }

        if (preg_match('/^Basic\s+(\S+)$/i', $authorization, $m) === 1) {
            $credentials = base64_decode($m[1], true);

            if ($credentials === false || ! str_contains($credentials, ':')) {
                return false;
            }

            [, $password] = explode(':', $credentials, 2);

            return hash_equals($this->secret(), $password);
        }

        return false;
    }

    public function parse(EmailDeliveryWebhookDTO $webhook): array
    {
        $decoded = json_decode($webhook->payload, true);

        if (! is_array($decoded)) {
            Log::warning('[utopia-brevo] cuerpo no es JSON: se ignora');

            return [];
        }

        // Brevo manda un objeto por evento, o una lista si el webhook es «batched».
        $records = array_is_list($decoded) ? $decoded : [$decoded];
        $events = [];

        foreach (array_slice($records, 0, self::MAX_EVENTS) as $record) {
            if (is_array($record)) {
                $event = $this->toEvent($record);
                if ($event !== null) {
                    $events[] = $event;
                }
            }
        }

        return $events;
    }

    private function toEvent(array $record): ?EmailDeliveryEventDTO
    {
        $name = is_string($record['event'] ?? null) ? strtolower($record['event']) : '';
        $bare = $this->bareMessageId($record['message-id'] ?? null);
        $context = [
            'evento' => $name,
            'message_id' => $bare,
            'correo' => $this->maskEmail($record['email'] ?? null),
            'ref' => $this->emailRef($record['email'] ?? null),
        ];

        if (! isset(self::EVENTS[$name])) {
            if (in_array($name, self::ONLY_LOG, true)) {
                Log::warning('[utopia-brevo] '.$name.' (sin cambio en email_deliveries)', $context + [
                    'motivo' => $this->reason($record),
                ]);
            }

            return null;
        }

        if ($bare === null) {
            Log::warning('[utopia-brevo] evento sin message-id: se ignora', $context);

            return null;
        }

        // Hi.Events guarda el Message-ID sin «<>» (SMTP); se acepta también con ellos por si cambia.
        $row = DB::table('email_deliveries')
            ->whereIn('provider_message_id', [$bare, '<'.$bare.'>'])
            ->orderBy('id')
            ->first(['provider_message_id', 'category']);

        if ($row === null) {
            Log::warning('[utopia-brevo] evento de un correo que no está en email_deliveries', $context);

            return null;
        }

        [$type, $bounceType] = self::EVENTS[$name];
        $context['categoria'] = $row->category;

        if ($type === EmailDeliveryEventType::BOUNCED || $type === EmailDeliveryEventType::SPAM_COMPLAINT) {
            $label = $type === EmailDeliveryEventType::SPAM_COMPLAINT ? 'QUEJA DE SPAM' : 'REBOTE '.$bounceType->name;
            Log::warning('[utopia-brevo] '.$label.': el correo no llegó', $context + ['motivo' => $this->reason($record)]);
        } else {
            Log::info('[utopia-brevo] '.$name, $context);
        }

        return new EmailDeliveryEventDTO(
            providerMessageId: (string) $row->provider_message_id,
            type: $type,
            occurredAt: $this->timestamp($record),
            bounceType: $bounceType,
        );
    }

    private function bareMessageId(mixed $value): ?string
    {
        if (! is_string($value)) {
            return null;
        }

        $id = trim(trim($value), '<>');

        return ($id === '' || strlen($id) > 250) ? null : $id;
    }

    private function timestamp(array $record): string
    {
        try {
            foreach (['ts_event', 'ts'] as $field) {
                if (is_numeric($record[$field] ?? null)) {
                    return Carbon::createFromTimestampUTC((int) $record[$field])->toDateTimeString();
                }
            }
        } catch (Throwable) {
            // se usa la hora actual
        }

        return Carbon::now()->utc()->toDateTimeString();
    }

    private function reason(array $record): ?string
    {
        return is_string($record['reason'] ?? null) ? mb_substr($record['reason'], 0, 300) : null;
    }

    private function maskEmail(mixed $email): ?string
    {
        if (! is_string($email) || ! str_contains($email, '@')) {
            return null;
        }

        [$local, $domain] = explode('@', $email, 2);

        return mb_substr($local, 0, 1).'***@'.$domain;
    }

    private function emailRef(mixed $email): ?string
    {
        return is_string($email) && $email !== '' ? substr(hash('sha256', strtolower(trim($email))), 0, 12) : null;
    }

    private function secret(): string
    {
        return (string) $this->config->get('services.brevo.webhook_secret');
    }
}
