<!DOCTYPE html>
<html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>{{ $notice['kind'] === 'driver_payment' ? 'Driver charge payment confirmed' : 'Return charges finalized' }}</title></head>
<body style="margin:0;background:#346EF6;font-family:Arial,sans-serif;color:#17315F;padding:24px 12px;">
<table role="presentation" style="width:100%;max-width:600px;margin:auto;background:#FFFFFF;border-radius:12px;"><tr><td style="padding:28px;overflow-wrap:anywhere;">
    <p style="font-weight:bold;">JamJade Car Rental</p>
    <h1 style="font-size:22px;">{{ $notice['kind'] === 'driver_payment' ? 'Driver charge payment confirmed' : 'Return charges finalized' }}</h1>
    <p>Hello {{ $notice['recipient_name'] }},</p>
    <p>{{ $notice['kind'] === 'driver_payment' ? 'Your payment for the Driver-responsible charges below was received.' : 'Your return charges are finalized. Review your breakdown below.' }}</p>
    <p><strong>Booking:</strong> {{ $notice['booking_code'] }}<br><strong>Responsibility:</strong> {{ ucfirst($notice['responsibility']) }}</p>
    <table style="width:100%;border-collapse:collapse;font-size:14px;">
        <thead><tr><th scope="col" style="text-align:left;padding:10px 0;border-bottom:1px solid #DDE8FF;">Charge</th><th scope="col" style="text-align:right;padding:10px 0;border-bottom:1px solid #DDE8FF;">{{ $notice['kind'] === 'driver_payment' ? 'Paid (PHP)' : 'Amount (PHP)' }}</th></tr></thead>
        <tbody>@foreach ($notice['charges'] as $charge)<tr>
            <td style="padding:12px 12px 12px 0;border-bottom:1px solid #DDE8FF;word-break:break-word;"><strong>{{ $charge['type'] }}</strong><br>{{ $charge['description'] }}</td>
            <td style="padding:12px 0;border-bottom:1px solid #DDE8FF;text-align:right;vertical-align:top;white-space:nowrap;">{{ number_format(($notice['kind'] === 'driver_payment' ? $charge['paid_cents'] : $charge['amount_cents']) / 100, 2) }}</td>
        </tr>@endforeach</tbody>
    </table>
    @if ($notice['kind'] === 'driver_payment')
        <p><strong>Payment received:</strong> PHP {{ number_format($notice['paid_cents'] / 100, 2) }}</p>
        @if ($notice['reference'])<p><strong>Payment reference:</strong> {{ $notice['reference'] }}</p>@endif
        @if ($notice['paid_at'])<p><strong>Paid:</strong> {{ \Carbon\CarbonImmutable::parse($notice['paid_at'])->setTimezone('Asia/Manila')->format('M j, Y, g:i A') }}</p>@endif
    @else
        <p><strong>Total charges:</strong> PHP {{ number_format($notice['total_cents'] / 100, 2) }}</p>
    @endif
    <p><strong>Balance for these charges:</strong> PHP {{ number_format($notice['remaining_cents'] / 100, 2) }}<br><span style="font-size:13px;">As of {{ \Carbon\CarbonImmutable::parse($notice['as_of'])->setTimezone('Asia/Manila')->format('M j, Y, g:i A') }}</span></p>
    @if ($notice['remaining_cents'] > 0)
        <p>Open JamJade, go to {{ $notice['responsibility'] === 'driver' ? 'Services' : 'Rentals' }}, select this booking, then review and pay your outstanding charges.</p>
    @else
        <p>No payment is due for these charges. Open this booking in JamJade to review the details.</p>
    @endif
</td></tr></table>
@if ($notice['is_demo'] ?? false)
<p>Mock defense settlement. PayPal collected PHP {{ number_format($notice['provider_amount'], 2) }}.</p>
@endif
</body></html>
