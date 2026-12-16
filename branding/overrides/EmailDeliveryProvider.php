<?php

namespace HiEvents\DomainObjects\Enums;

enum EmailDeliveryProvider: string
{
    use BaseEnum;

    case POSTMARK = 'postmark';
    // Utopia (cambio 0c672c): acuse de entrega de Brevo (POST /api/public/webhooks/email-delivery/brevo)
    case BREVO = 'brevo';
}
