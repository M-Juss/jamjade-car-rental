<?php

namespace App\Mail;

use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;

class BookingChargeMail extends Mailable
{
    public function __construct(public readonly array $notice) {}

    public function envelope(): Envelope
    {
        $title = $this->notice['kind'] === 'driver_payment' ? 'Driver charge payment confirmed' : 'Return charges finalized';

        return new Envelope(subject: $title.' — '.$this->notice['booking_code']);
    }

    public function content(): Content
    {
        return new Content(view: 'emails.bookings.charges', text: 'emails.bookings.charges-text');
    }

    public function attachments(): array
    {
        return [];
    }
}
