JamJade Car Rental
{{ $notice['kind'] === 'driver_payment' ? 'Driver charge payment confirmed' : 'Return charges finalized' }}

Hello {{ $notice['recipient_name'] }},
{{ $notice['kind'] === 'driver_payment' ? 'Your payment for the Driver-responsible charges below was received.' : 'Your return charges are finalized. Review your breakdown below.' }}

Booking: {{ $notice['booking_code'] }}
Responsibility: {{ ucfirst($notice['responsibility']) }}

@foreach ($notice['charges'] as $charge)
{{ $charge['type'] }}: PHP {{ number_format(($notice['kind'] === 'driver_payment' ? $charge['paid_cents'] : $charge['amount_cents']) / 100, 2) }}{{ $notice['kind'] === 'driver_payment' ? ' paid' : '' }}
Reason: {{ $charge['description'] }}
@endforeach

@if ($notice['kind'] === 'driver_payment')
Payment received: PHP {{ number_format($notice['paid_cents'] / 100, 2) }}
@if ($notice['reference'])
Payment reference: {{ $notice['reference'] }}
@endif
@if ($notice['paid_at'])
Paid: {{ \Carbon\CarbonImmutable::parse($notice['paid_at'])->setTimezone('Asia/Manila')->format('M j, Y, g:i A') }}
@endif
@else
Total charges: PHP {{ number_format($notice['total_cents'] / 100, 2) }}
@endif
Balance for these charges: PHP {{ number_format($notice['remaining_cents'] / 100, 2) }}
As of {{ \Carbon\CarbonImmutable::parse($notice['as_of'])->setTimezone('Asia/Manila')->format('M j, Y, g:i A') }}

@if ($notice['remaining_cents'] > 0)
Open JamJade, go to {{ $notice['responsibility'] === 'driver' ? 'Services' : 'Rentals' }}, select this booking, then review and pay your outstanding charges.
@else
No payment is due for these charges. Open this booking in JamJade to review the details.
@endif

@if ($notice['is_demo'] ?? false)
Mock defense settlement. PayPal collected PHP {{ number_format($notice['provider_amount'], 2) }}.
@endif
