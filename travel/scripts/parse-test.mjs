// Checks travel/parse.js against made-up booking emails written in the
// shapes airlines, Marriott and National use: one with schema.org JSON-LD,
// the rest plain text that has to be read. None of these are real emails;
// the wording of real ones varies, which is why text-read bookings are
// marked "check this" in the app.
//
//   node travel/scripts/parse-test.mjs
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';

const P = createRequire(import.meta.url)('../parse.js');
const REF = Date.parse('2026-09-20T12:00:00Z');
let n = 0;
const test = (name, fn) => { fn(); n++; console.log('ok -', name); };
const one = (msg, type) => {
  const r = P.parseEmail({ date: REF, ...msg });
  const list = r.bookings.filter(b => !type || b.type === type);
  return { r, list, b: list[0] };
};

test('JSON-LD flight reservation', () => {
  const html = `<html><head><script type="application/ld+json">${JSON.stringify({
    '@context': 'http://schema.org', '@type': 'FlightReservation', reservationNumber: 'RXJ34P',
    reservationStatus: 'http://schema.org/ReservationConfirmed', underName: { '@type': 'Person', name: 'Tom Allison' },
    reservationFor: { '@type': 'Flight', flightNumber: '110', airline: { '@type': 'Airline', name: 'United', iataCode: 'UA' },
      departureAirport: { '@type': 'Airport', name: 'San Francisco Airport', iataCode: 'SFO' }, departureTime: '2027-03-04T20:15:00-08:00',
      arrivalAirport: { '@type': 'Airport', name: 'John F. Kennedy International Airport', iataCode: 'JFK' }, arrivalTime: '2027-03-05T06:30:00-05:00' },
  })}</script></head><body>Thanks for flying</body></html>`;
  const { b } = one({ html, subject: 'Your United flight', from: 'United <unitedairlines@united.com>' });
  assert.equal(b.type, 'flight'); assert.equal(b.guess, false);
  assert.equal(b.conf, 'RXJ34P'); assert.equal(b.airlineCode, 'UA'); assert.equal(b.flightNo, '110');
  assert.equal(b.from, 'SFO'); assert.equal(b.to, 'JFK');
  assert.equal(b.dep, '2027-03-04T20:15'); assert.equal(b.depIso, '2027-03-04T20:15:00-08:00');
  assert.equal(b.arr, '2027-03-05T06:30'); assert.equal(b.traveller, 'Tom Allison');
});

test('JSON-LD in @graph with hotel and car', () => {
  const html = `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@graph': [
    { '@type': 'LodgingReservation', reservationNumber: '81234567', reservationStatus: 'https://schema.org/ReservationConfirmed',
      reservationFor: { '@type': 'LodgingBusiness', name: 'Courtyard Boston Downtown', address: { streetAddress: '275 Tremont St', addressLocality: 'Boston', addressRegion: 'MA', postalCode: '02116', addressCountry: 'US' }, telephone: '+1 617-426-1400' },
      checkinDate: '2026-10-16T16:00:00-04:00', checkoutDate: '2026-10-19T11:00:00-04:00' },
    { '@type': 'RentalCarReservation', reservationNumber: '1234567890', reservationFor: { '@type': 'Car', name: 'Midsize', rentalCompany: { name: 'National' } },
      pickupLocation: { name: 'Boston Logan (BOS)', address: { addressLocality: 'Boston' } }, pickupTime: '2026-10-16T13:30:00-04:00',
      dropoffLocation: { name: 'Boston Logan (BOS)' }, dropoffTime: '2026-10-19T10:00:00-04:00' },
  ] })}</script>`;
  const r = P.parseEmail({ html, date: REF });
  const h = r.bookings.find(x => x.type === 'hotel'), c = r.bookings.find(x => x.type === 'car');
  assert.equal(h.name, 'Courtyard Boston Downtown'); assert.equal(h.checkIn, '2026-10-16'); assert.equal(h.checkOut, '2026-10-19');
  assert.equal(h.checkInTime, '16:00'); assert.equal(h.city, 'Boston'); assert.match(h.address, /275 Tremont St, Boston, MA/);
  assert.equal(c.company, 'National'); assert.equal(c.pickup, '2026-10-16T13:30'); assert.equal(c.dropoff, '2026-10-19T10:00'); assert.equal(c.carClass, 'Midsize');
});

test('United-style text email', () => {
  const text = `Your trip confirmation
Confirmation number: KQ7T2M
Fri, Oct 16, 2026
UA 1234
Denver, CO, US (DEN) to Boston, MA, US (BOS)
Departs 7:05 AM   Arrives 12:50 PM
Seat 23C
Mon, Oct 19, 2026
UA 987
Boston, MA, US (BOS) to Denver, CO, US (DEN)
Departs 6:15 PM   Arrives 9:02 PM`;
  const { list } = one({ text, subject: 'Your United flight confirmation - KQ7T2M', from: 'United Airlines <unitedairlines@united.com>' }, 'flight');
  assert.equal(list.length, 2);
  assert.deepEqual([list[0].flightNo, list[0].from, list[0].to, list[0].dep, list[0].arr], ['1234', 'DEN', 'BOS', '2026-10-16T07:05', '2026-10-16T12:50']);
  assert.deepEqual([list[1].flightNo, list[1].from, list[1].to, list[1].dep, list[1].arr], ['987', 'BOS', 'DEN', '2026-10-19T18:15', '2026-10-19T21:02']);
  assert.equal(list[0].conf, 'KQ7T2M'); assert.equal(list[0].guess, true);
});

test('Frontier-style email, flight number without the airline code', () => {
  const text = `Your trip confirmation code is TRZ4KD
Flight 2154
Orlando (MCO) → Philadelphia (PHL)
Thursday, November 5
Depart 10:40am  Arrive 1:18pm`;
  const { b } = one({ text, subject: 'Your Frontier Airlines Itinerary', from: 'Frontier Airlines <noreply@emails.flyfrontier.com>' }, 'flight');
  assert.equal(b.airlineCode, 'F9'); assert.equal(b.flightNo, '2154');
  assert.equal(b.from, 'MCO'); assert.equal(b.to, 'PHL');
  assert.equal(b.dep, '2026-11-05T10:40'); assert.equal(b.arr, '2026-11-05T13:18'); assert.equal(b.conf, 'TRZ4KD');
});

test('Breeze-style email', () => {
  const text = `Booking confirmation: BZ8QPA
MX 312  CHS - HPN
Sat 12/05/2026  3:25 PM - 5:20 PM`;
  const { b } = one({ text, subject: 'Breeze Airways booking confirmation', from: 'Breeze Airways <hello@flybreeze.com>' }, 'flight');
  assert.equal(b.airlineCode, 'MX'); assert.equal(b.flightNo, '312'); assert.equal(b.from, 'CHS'); assert.equal(b.to, 'HPN');
  assert.equal(b.dep, '2026-12-05T15:25'); assert.equal(b.arr, '2026-12-05T17:20');
});

test('overnight flight lands the next day', () => {
  const text = `Confirmation: LX9PQR\nDL 404  LAX to JFK\nOct 20, 2026 11:30 PM - 7:55 AM`;
  const { b } = one({ text, from: 'Delta <DeltaAirLines@t.delta.com>' }, 'flight');
  assert.equal(b.dep, '2026-10-20T23:30'); assert.equal(b.arr, '2026-10-21T07:55');
});

test('Marriott-style text email', () => {
  const text = `Thank you for booking with us.
Confirmation Number: 81234567
Courtyard Boston Downtown
275 Tremont Street, Boston, MA 02116
Check-in: Friday, October 16, 2026 4:00 PM
Check-out: Monday, October 19, 2026 11:00 AM
1 Room, 2 Adults`;
  const { b } = one({ text, subject: 'Reservation Confirmation #81234567 for Courtyard Boston Downtown', from: 'Marriott Bonvoy <reservations@res.marriott.com>' }, 'hotel');
  assert.equal(b.name, 'Courtyard Boston Downtown'); assert.equal(b.conf, '81234567');
  assert.equal(b.checkIn, '2026-10-16'); assert.equal(b.checkOut, '2026-10-19'); assert.equal(b.checkInTime, '16:00');
  assert.match(b.address, /275 Tremont Street/);
});

test('National-style text email', () => {
  const text = `Your reservation is confirmed.
Confirmation Number: 1234567890
Pick-Up
Friday, October 16, 2026 1:30 PM
Denver International Airport (DEN)
Return
Monday, October 19, 2026 10:00 AM
Denver International Airport (DEN)
Vehicle Class: Midsize`;
  const { b } = one({ text, subject: 'National Car Rental Reservation Confirmation', from: 'National Car Rental <nationalcar@nationalcar.com>' }, 'car');
  assert.equal(b.company, 'National'); assert.equal(b.conf, '1234567890');
  assert.equal(b.pickup, '2026-10-16T13:30'); assert.equal(b.dropoff, '2026-10-19T10:00');
  assert.equal(b.pickupPlace, 'Denver International Airport (DEN)'); assert.equal(b.carClass, 'Midsize'); assert.equal(b.city, 'Denver');
});

test('cancellation marks the booking cancelled', () => {
  const text = `Your reservation has been cancelled.\nConfirmation number: KQ7T2M\nUA 1234 DEN to BOS\nOct 16, 2026 7:05 AM`;
  const { b, r } = one({ text, subject: 'Your flight has been cancelled', from: 'United <unitedairlines@united.com>' }, 'flight');
  assert.equal(r.cancelled, true); assert.equal(b.status, 'cancelled');
});

test('same flight from two emails gets the same id', () => {
  const a = one({ text: 'UA 1234 DEN to BOS Oct 16, 2026 7:05 AM', from: 'x@united.com' }, 'flight').b;
  const c = one({ text: 'Flight UA1234 Denver (DEN) to Boston (BOS) on Friday, October 16, 2026', from: 'friend@example.com' }, 'flight').b;
  assert.equal(a.id, c.id);
});

test('a newsletter is not a booking', () => {
  const text = `Fall sale! Fly to 100 cities from $49. Book by Oct 1, 2026. Use code FALL49 at checkout. Terms apply. AA 12 is not a flight here.`;
  const { r } = one({ text, subject: 'Fall sale: fares from $49', from: 'Deals <deals@example.com>' });
  assert.equal(r.bookings.length, 0);
});

test('HTML tables become readable lines', () => {
  const t = P.htmlToText('<table><tr><td>Flight</td><td>UA&nbsp;1234</td></tr><tr><td>Depart</td><td>7:05&nbsp;AM</td></tr></table>');
  assert.match(t, /Flight\s+UA 1234\nDepart\s+7:05 AM/);
});

test('dates in many shapes', () => {
  const d = s => P.findDates(s, REF).map(x => x.date);
  assert.deepEqual(d('2026-10-01'), ['2026-10-01']);
  assert.deepEqual(d('Thu, Oct 1, 2026'), ['2026-10-01']);
  assert.deepEqual(d('1st October 2026'), ['2026-10-01']);
  assert.deepEqual(d('10/01/2026'), ['2026-10-01']);
  assert.deepEqual(d('25/12/2026'), ['2026-12-25']);
  assert.deepEqual(d('01OCT26'), ['2026-10-01']);
  assert.deepEqual(d('Jan 5'), ['2027-01-05']);   // no year, after the email -> next January
});

// ---- Layouts seen in real booking emails (2026), with made-up names and codes ----
// Blocks of HTML table cells with Windows line endings, as the airlines send them.
const rows = (...cells) => '<table>\r\n' + cells.map(c => '<tr>\r\n  <td>\r\n    ' + c + '\r\n  </td>\r\n</tr>\r\n\r\n\r\n').join('') + '</table>';

test('Alaska: "Flight 1 . Tue Dec 15" says which leg, not the flight number (AS 474 does)', () => {
  const leg = (n, day, no, a, b, dep, arr) => ['Flight ' + n + ' . ' + day, 'Alaska Airlines', 'AS ' + no + ' . Boeing 737-900 (Winglets) Passenger',
    a, b, 'Somewhere', 'Elsewhere', dep, arr, day, day, 'Traveler(s):', 'Pat Example', '18C . Class: G COACH', 'Next flight'].join('\n\n');
  const text = 'Confirmation code\n\nQWZXRT\n\n' + leg(1, 'Tue Dec 15', 474, 'RDU', 'SAN', '5:10 PM', '8:01 PM') + '\n\n'
    + leg(2, 'Sat Dec 19', 434, 'SAN', 'RDU', '10:03 AM', '5:44 PM');
  const { list } = one({ text, subject: 'Alaska Airlines confirmation', from: 'Alaska Airlines <ConfirmationMail@alaskaair.com>', date: Date.parse('2026-10-01') }, 'flight');
  assert.deepEqual(list.map(b => [b.airlineCode + ' ' + b.flightNo, b.from, b.to, b.dep]), [
    ['AS 474', 'RDU', 'SAN', '2026-12-15T17:10'],
    ['AS 434', 'SAN', 'RDU', '2026-12-19T10:03'],
  ]);
});

test('JetBlue: airports before "Flight 1184", times after, and a traveller section that repeats the numbers', () => {
  const html = '<html><body>' + rows('Your JetBlue confirmation code is ZXQWER',
    'RDU', 'BOS', 'Flight 1184', 'Wed, Jun 3', '2:59 PM', 'Terminal: 2', '-', 'Wed, Jun 3', '4:59 PM',
    'BOS', 'LHR', 'Flight 1620', 'Wed, Jun 3', '6:30 PM', 'Terminal: C', '-', 'Thu, Jun 4', '6:30 AM',
    'LHR', 'JFK', 'Flight 0020', 'Wed, Jun 10', '11:55 AM', 'Terminal: 2', '-', 'Wed, Jun 10', '3:07 PM',
    'Your Traveler Details', 'Boston', 'BOS', 'London-Heathrow', 'LHR', 'Flight #', '1620', 'Seat:', '22D',
    'New York', 'JFK', 'Raleigh/Durham', 'RDU', 'Flight #', '0020', 'Seat:', '8D') + '</body></html>';
  const { list } = one({ html, subject: 'JetBlue booking confirmation - ZXQWER', from: 'JetBlue <jetblueairways@needtoknow.jetblue.com>', date: Date.parse('2026-03-01') }, 'flight');
  assert.deepEqual(list.map(b => [b.flightNo, b.from, b.to, b.dep, b.arr]), [
    ['1184', 'RDU', 'BOS', '2026-06-03T14:59', '2026-06-03T16:59'],
    ['1620', 'BOS', 'LHR', '2026-06-03T18:30', '2026-06-04T06:30'],
    ['20', 'LHR', 'JFK', '2026-06-10T11:55', '2026-06-10T15:07'],
  ]);
  assert.deepEqual(list.map(b => b.terminal), ['2', 'C', '2'], 'the departure terminal written with each flight');
});

test('Frontier check-in: each flight\'s details come before "Flight Number:"', () => {
  const html = rows('Your Flight Details', 'DEPARTING FLIGHT', 'RDU to CLE', 'Monday, June 15, 2026', 'Trip Time: 1 hrs., 45 min.',
    '3:18 PM', 'Raleigh-Durham, NC (RDU)', '5:03 PM', 'Cleveland, OH (CLE)', 'Flight Number: 3073',
    'RETURN FLIGHT', 'CLE to RDU', 'Friday, June 19, 2026', 'Trip Time: 1 hrs., 31 min.',
    '1:02 PM', 'Cleveland, OH (CLE)', '2:33 PM', 'Raleigh-Durham, NC (RDU)', 'Flight Number: 3074',
    'Book flight', '©2026 Frontier Airlines. 4545 Airport Way | Denver, CO 80239', '06/14/26 01:33 PM');
  const { list } = one({ html, subject: "It's time to check in for your flight to Cleveland", from: 'flights@emails.flyfrontier.com', date: Date.parse('2026-06-14') }, 'flight');
  assert.deepEqual(list.map(b => [b.flightNo, b.from, b.to, b.dep, b.arr]), [
    ['3073', 'RDU', 'CLE', '2026-06-15T15:18', '2026-06-15T17:03'],
    ['3074', 'CLE', 'RDU', '2026-06-19T13:02', '2026-06-19T14:33'],
  ]);
});

test('Delta trip details: "Boarding Closes" before the departure time is not the departure', () => {
  const html = rows('CONFIRMATION #', 'ABC123', 'Prepare For Takeoff', 'To Raleigh, NC', 'Flight 1 of 1', 'DL5400', 'Boarding Closes 1:26 PM',
    '1:41 PM1h 28m', 'Sun, Nov 08', '3:09 PM', 'CVG-', '-', 'RDU', 'Cincinnati, OH', 'Raleigh, NC', 'Your Onboard Experience', 'Seat',
    'Remember boarding closes 15 minutes prior to departure.');
  const { list } = one({ html, subject: 'Your CVG > RDU Trip Details', from: 'DeltaAirLines@t.delta.com', date: Date.parse('2026-11-05') }, 'flight');
  assert.deepEqual(list.map(b => [b.airlineCode, b.flightNo, b.from, b.to, b.dep, b.arr]), [['DL', '5400', 'CVG', 'RDU', '2026-11-08T13:41', '2026-11-08T15:09']]);
});

test('Frontier booking: "Departs CLE … Arrives RDU", not the seats list below ("RDU-CLE 13F")', () => {
  const html = rows('Booking Confirmation: MNBVCX', 'Departing Flight: September 7, 2026', 'Flight', '#3073', 'Departs', 'RDU', '3:32 PM', 'Raleigh/Durham',
    'Arrives', 'CLE', '5:15 PM', 'Cleveland', 'Return Trip: September 11, 2026', 'Flight', '#3074', 'Departs', 'CLE', '1:34 PM', 'Cleveland',
    'Arrives', 'RDU', '3:09 PM', 'Raleigh/Durham', 'Outbound Seats', 'RDU-CLE 13F', 'Return Seats', 'CLE-RDU 18A');
  const { list } = one({ html, subject: 'Booking Confirmation: MNBVCX. Your Upcoming Trip to CLE', from: 'flights@t.flyfrontier.com', date: Date.parse('2026-08-31') }, 'flight');
  assert.deepEqual(list.map(b => [b.flightNo, b.from, b.to, b.dep, b.arr, b.conf]), [
    ['3073', 'RDU', 'CLE', '2026-09-07T15:32', '2026-09-07T17:15', 'MNBVCX'],
    ['3074', 'CLE', 'RDU', '2026-09-11T13:34', '2026-09-11T15:09', 'MNBVCX'],
  ]);
});

test('booking data with a bare "Z" (American) is read as the local time it really is', () => {
  const ld = [{ '@context': 'http://schema.org', '@type': 'FlightReservation', reservationNumber: 'QWERTY', reservationStatus: 'Confirmed',
    reservationFor: { '@type': 'Flight', flightNumber: 'AA 2379', airline: { name: 'American Airlines', iataCode: 'AA' },
      departureAirport: { name: 'Raleigh-Durham', iataCode: 'RDU' }, departureTime: '2026-06-15T18:25Z',
      arrivalAirport: { name: 'Charlotte', iataCode: 'CLT' }, arrivalTime: '2026-06-15T19:45Z' } }];
  const { b } = one({ html: '<script type="application/ld+json">' + JSON.stringify(ld) + '</script><p>6:25 PM AA 2379</p>' }, 'flight');
  assert.equal(b.flightNo, '2379'); assert.equal(b.dep, '2026-06-15T18:25'); assert.equal(b.depIso, '');
});

test('booking data with a landing time equal to take-off (Frontier) has no landing time', () => {
  const ld = { '@context': 'http://schema.org', '@type': 'FlightReservation', reservationNumber: 'ASDFGH',
    reservationFor: { '@type': 'Flight', flightNumber: '3074', airline: { name: 'Frontier Airlines', iataCode: 'F9' },
      departureAirport: { iataCode: 'CLE' }, departureTime: '2026-06-19T13:02', arrivalAirport: { iataCode: 'RDU' }, arrivalTime: '2026-06-19T13:02' } };
  const { b } = one({ html: '<script type="application/ld+json">' + JSON.stringify(ld) + '</script>' }, 'flight');
  assert.equal(b.dep, '2026-06-19T13:02'); assert.equal(b.arr, '');
});

test('Marriott "Plan for your upcoming stay": an earlier "check in" in the text is not the check-in', () => {
  const html = rows('Humaniti Hotel Montreal, Autograph Collection', '340 de la Gauchetiere O Montreal, Quebec H2Z0C3 Canada',
    'Message your hotel, check in, order food, and more with the Marriott Bonvoy App.', 'Plan Your Activities',
    'Confirmation Number', '12345678', 'Check-In', 'Tue, Jul 07, 2026', '04:00 PM', 'Check-Out', 'Sat, Jul 11, 2026', '12:00 PM');
  const { b } = one({ html, subject: 'Plan for your upcoming stay at Humaniti Hotel Montreal, Autograph Collection on Tuesday, July 7, 2026',
    from: 'reservations@res-marriott.com', date: Date.parse('2026-07-02') }, 'hotel');
  assert.equal(b.name, 'Humaniti Hotel Montreal, Autograph Collection'); assert.equal(b.conf, '12345678');
  assert.equal(b.checkIn, '2026-07-07'); assert.equal(b.checkOut, '2026-07-11'); assert.equal(b.checkInTime, '16:00');
  assert.match(b.address, /Gauchetiere/);
});

test('National: the car class, not the sentence about car classes', () => {
  const html = rows('Confirmation:', '11223344', 'Thanks for choosing National. You reserved a Midsize vehicle on September 7, 2026 at CLEVELAND INTL ARPT .',
    'If one is specifically needed, please reserve the appropriate car class to ensure the location will have one ready.',
    'PICK UP', 'CLEVELAND INTL ARPT ( CLE )', 'Mon, September 7, 2026', '5:30 PM', 'RETURN', 'CLEVELAND INTL ARPT ( CLE )', 'Fri, September 11, 2026', '1:00 PM',
    'Vehicle', 'Midsize', 'Toyota Corolla or similar');
  const { b } = one({ html, subject: 'Confirmed: National Car Rental Reservation at CLEVELAND INTL ARPT on September 7, 2026 (CLE)', from: 'reservations@nationalcar.com', date: Date.parse('2026-08-31') }, 'car');
  assert.equal(b.carClass, 'Midsize'); assert.equal(b.pickup, '2026-09-07T17:30'); assert.equal(b.dropoff, '2026-09-11T13:00'); assert.equal(b.conf, '11223344');
});

test('airport parking is parking, not a hotel ("00:30 AM" included)', () => {
  const html = rows('Thank you for reserving for <strong>ParkRDU Central</strong>. Your confirmation number is <strong>ABCDE</strong>.',
    'Booking Reference&#58;', 'ABCDE', 'Arrival Date &#38; Time&#58;', '02/04/26 06:00 AM', 'Exit Date &#38; Time&#58;', '02/06/26 00:30 AM');
  const { r } = one({ html, subject: 'Booking ABCDE Parking Confirmation', from: 'noreply@parkrdu.com', date: Date.parse('2026-02-02') });
  assert.equal(r.bookings.length, 1);
  const b = r.bookings[0];
  assert.equal(b.type, 'other'); assert.match(b.title, /^Parking/); assert.equal(b.conf, 'ABCDE');
  assert.equal(b.start, '2026-02-04T06:00'); assert.equal(b.end, '2026-02-06T00:30');
});

test('ParkRDU: "15:00 PM" is 3 pm, and the pass has its plate, its airport and its QR code\'s text', () => {
  const html = '<td>Thank you for reserving for <strong>ParkRDU Central</strong>. Your confirmation number is <strong>QW3RT</strong>.</td>'
    + '<img src="https://parkrdu.com/RaleighDurhambooking/barcode/QRCodeGen?data=CHRES1111111QW3RT" alt="">'
    + rows('Booking Reference&#58; ', 'QW3RT', 'Airport&#58; ', 'ParkRDU Central ', 'Arrival Date &#38; Time&#58; ', '11/02/26 15:00 PM',
      'Exit Date &#38; Time&#58; ', '11/08/26 16:00 PM', 'License plate&#58; ', 'XYZ9876');
  const { b } = one({ html, subject: 'Booking QW3RT Parking Confirmation', from: 'noreply@parkrdu.com', date: Date.parse('2026-10-26') });
  assert.equal(b.parking, true); assert.equal(b.conf, 'QW3RT'); assert.equal(b.place, 'ParkRDU Central');
  assert.equal(b.start, '2026-11-02T15:00'); assert.equal(b.end, '2026-11-08T16:00');
  assert.equal(b.plate, 'XYZ9876'); assert.equal(b.airport, 'RDU'); assert.equal(b.qr, 'CHRES1111111QW3RT');
  assert.equal(b.guess, false, 'in and out and the reference: nothing to check');
});
test('one ParkRDU pass is one booking, read from its HTML or its plain text: the lot, plate and id the same either way', () => {
  const html = '<td>Thank you for reserving for <strong>ParkRDU Central</strong>. Your confirmation number is <strong>QX7PL</strong>.</td>'
    + rows('Booking Reference&#58; ', 'QX7PL', 'Airport&#58; ', 'ParkRDU Central ', 'Arrival Date &#38; Time&#58; ', '01/12/27 16:00 PM',
      'Exit Date &#38; Time&#58; ', '01/16/27 11:00 AM', 'License plate&#58; ', 'XYZ9876');
  const text = '| Thank you for reserving for *ParkRDU Central*. Your stay is prepaid. Your confirmation number is *QX7PL*. |\n'
    + '| Booking Reference: | QX7PL |\n| Airport: | ParkRDU Central |\n| Arrival Date & Time: | 01/12/27 16:00 PM |\n| Exit Date & Time: | 01/16/27 11:00 AM |\n| License plate: | XYZ9876 |\n';
  const msg = { subject: 'Booking QX7PL Parking Confirmation', from: 'Raleigh-Durham International Airport Parking Administration <noreply@parkrdu.com>', date: Date.parse('2026-10-26') };
  const a = one({ ...msg, html }).b, b = one({ ...msg, text }).b, c = one({ ...msg, html, text }).b;
  for (const x of [a, b, c]) {
    assert.deepEqual([x.place, x.title, x.plate, x.airport, x.conf, x.start, x.end], ['ParkRDU Central', 'Parking · ParkRDU Central', 'XYZ9876', 'RDU', 'QX7PL', '2027-01-12T16:00', '2027-01-16T11:00']);
  }
  assert.equal(a.id, b.id); assert.equal(a.id, c.id);
  // the id is the booking reference, whatever else a reading finds (or misses)
  assert.equal(P.idFor({ ...a, title: 'Parking', place: '' }), a.id);
  assert.notEqual(P.idFor({ ...a, conf: 'OTHER' }), a.id, 'another reference is another pass');
});
test('a QR code is only taken from a QR or barcode image, never a link or a logo', () => {
  const base = rows('Thank you for reserving for <strong>ParkRDU Central</strong>. Your confirmation number is <strong>QW3RT</strong>.', 'Arrival Date &#38; Time&#58; ', '11/02/26 06:00 AM');
  const qr = img => one({ html: img + base, subject: 'Booking QW3RT Parking Confirmation', from: 'noreply@parkrdu.com', date: Date.parse('2026-10-26') }).b.qr;
  assert.equal(qr('<img src="https://parkrdu.com/content/logo.png?data=abc">'), undefined);
  assert.equal(qr('<img src="https://example.com/qr?data=https%3A%2F%2Fevil.example%2F">'), undefined, 'a web address is not a pass');
  assert.equal(qr('<img src="https://chart.example/chart?cht=qr&amp;chl=PASS%20123">'), 'PASS 123');
});

// Rides: the shapes of real Uber and Lyft receipts (cells and rows as the
// app's HTML reader leaves them), which reach the app through the Travel label.
const UBER = 'Jul 7, 2026 12:58 PM\nThanks for riding, Tom  We hope you enjoyed your ride this afternoon.\nTotal  $24.96\nTrip fare  CA$23.90\n' +
  'Trip details\nUberX PIN\n19.20 kilometers, 20 minutes\n1:40 PM\nAéroport international Pierre-Elliott-Trudeau de Montréal (YUL), Dorval, QC H4Y 1G7, CA\n' +
  '2:01 PM\n340 rue de la Gauchetière O, Montréal, QC H2Z 0C3, CA\n1:40 PM\nAéroport international (YUL), Dorval, QC\n2:01 PM\n340 rue de la Gauchetière O, Montréal';
test('Uber ride receipt -> a ride, pickup to drop-off', () => {
  const { b, r } = one({ text: UBER, subject: '[Personal] Your Tuesday afternoon trip with Uber', from: 'Uber Receipts <noreply@uber.com>' });
  assert.equal(r.bookings.length, 1);
  assert.equal(b.type, 'other'); assert.equal(b.ride, true); assert.equal(b.guess, false);
  assert.equal(b.title, 'Uber ride · $24.96');
  assert.equal(b.place, 'Montreal airport → 340 rue de la Gauchetière O');
  assert.equal(b.start, '2026-07-07T13:40'); assert.equal(b.end, '2026-07-07T14:01');
});
test('the charge summary and the receipt for one Uber ride are one booking', () => {
  const a = one({ text: UBER, subject: '[Personal] Your Tuesday afternoon trip with Uber', from: 'noreply@uber.com' }).b;
  const c = one({ text: UBER.replace('Thanks for riding', 'This is your charge summary'), subject: '[Personal] Your Tuesday afternoon trip with Uber', from: 'noreply@uber.com' }).b;
  assert.equal(a.id, c.id);
});
test('Lyft ride receipt -> a ride', () => {
  const text = 'Lyft\nThanks for riding with Ahmad Jawad!\nYOUR RIDE TO 975 BOULEVARD ROMÉO-VACHON N ON JULY 11, 2026 AT 10:36 AM\nApple Pay (Visa)  CA$28.96\n' +
    'Standard fare (19.40km, 23m 17s)  CA$24.29\nYour trip\nPickup 10:36 AM\n345 Rue de la Gauchetière O, Montréal, QC H2Z, Canada\n' +
    'Drop-off 10:59 AM\n975 Boulevard Roméo-Vachon N, Dorval, QC H4Y, Canada\nReceipt #2239722285473282210';
  const { b } = one({ text, subject: 'Your ride with Ahmad Jawad on July 11', from: 'Lyft <no-reply@lyftmail.com>' });
  assert.equal(b.title, 'Lyft ride · CA$28.96');
  assert.equal(b.place, '345 Rue de la Gauchetière O → 975 Boulevard Roméo-Vachon N');
  assert.equal(b.start, '2026-07-11T10:36'); assert.equal(b.end, '2026-07-11T10:59');
});
test('other Uber and Lyft mail is never a booking', () => {
  for (const [subject, from, text] of [
    ['Your Tuesday evening order with Uber Eats', 'Uber Eats <noreply@uber.com>', 'Pickup 7:10 PM\n12 Main St, Apex, NC 27502\nTotal $31.00'],
    ['Reservation confirmed for Wednesday, June 3', 'Uber <no-reply@uber.com>', 'Pickup is at 1:20pm from 503 Samara St, Raleigh, NC\nVehicle: Toyota Camry'],
    ['20% off your next ride', 'Lyft <no-reply@marketing.lyftmail.com>', 'Rental car deals, pick up Oct 3, 2026 10:00 AM'],
  ]) assert.equal(one({ subject, from, text }).r.bookings.length, 0, subject);
});

// ---- bookings with no date, and what is missing ----
// A made-up email in the layout of one real Frontier confirmation that had no day anywhere in it.
const NODATE = `Confirmation Email - Confirmed\n\n Miles# XXXXX01234 | Elite Silver Member | Points 100\n\n RDU\n\n CLE\n\n Raleigh/Durham to Cleveland\n\n Confirmation Code\n ZQ4RTE\n\n Your Itinerary\n\n Departing Flight:\n Departing Flight:\n\n Flight\n #3073\n\n Departs RDU\n 4:04 PM Raleigh/Durham Arrives CLE\n 5:51 PM Cleveland\n\n Passenger Details\n\n Pat Example\n\n Outbound Seats\n RDU-CLE 19A\n\n Total Cost\n\n Airfare $40.58\n Total 209.98\n Payment Type Visa\n Status Approved\n\nPrivacy Policy\n 4545 Airport Way, Denver, CO 80239\n 10/13/26 06:54 PM\n`;
const NODATE_MSG = { text: NODATE, subject: '    Booking Confirmation: ZQ4RTE – Your Upcoming Trip to Cleveland', from: 'Frontier Airlines <flights@t.flyfrontier.com>', date: Date.parse('2026-10-13T18:54:05Z') };
test('a flight with no day in the email is kept (not dropped) with its times, to be given a day', () => {
  const { r, b } = one(NODATE_MSG, 'flight');
  assert.equal(r.bookings.length, 1);
  assert.equal(b.flightNo, '3073'); assert.equal(b.from, 'RDU'); assert.equal(b.to, 'CLE'); assert.equal(b.conf, 'ZQ4RTE');
  assert.equal(b.dep, ''); assert.equal(b.depTime, '16:04'); assert.equal(b.arrTime, '17:51'); assert.equal(b.guess, true);
  assert.deepEqual(P.missingFields(b), ['date']);
});
test("the email's own print stamp is never the day you fly, even a day off from the email's date", () => {
  for (const date of ['2026-10-13T18:54:05Z', '2026-10-14T01:30:00Z', '2026-10-12T23:59:00Z']) assert.equal(one({ ...NODATE_MSG, date: Date.parse(date) }, 'flight').b.dep, '', date);
  // but a date that is not a stamp still counts
  assert.equal(P.realDates('Departs 10/20/2026 at 4:04 PM', Date.parse('2026-10-13T18:54:05Z')).length, 1);
});
test('applyDate gives an undated flight its day and keeps the times, across midnight too', () => {
  const b = one(NODATE_MSG, 'flight').b;
  P.applyDate(b, '2026-11-02');
  assert.equal(b.dep, '2026-11-02T16:04'); assert.equal(b.arr, '2026-11-02T17:51'); assert.deepEqual(P.missingFields(b), []);
  const red = { type: 'flight', dep: '', depTime: '23:30', arrTime: '06:10' };
  P.applyDate(red, '2026-11-02'); assert.equal(red.arr, '2026-11-03T06:10');
});
test('only a plain reservation with no day is kept: marketing mail with a flight number is not', () => {
  assert.equal(one({ text: 'Flight 3073 deals from RDU to CLE. Book now!', subject: 'Fares you will love', from: 'Frontier <deals@mkt.flyfrontier.com>', date: REF }, 'flight').list.length, 0, 'no booking subject');
  assert.equal(one({ text: 'Flight 3073 on Frontier', subject: 'Your booking', from: 'Someone <a@example.com>', date: REF }, 'flight').list.length, 0, 'no airports');
});
test('a hotel or car confirmation with no dates is kept for "To check"', () => {
  const hotel = one({ text: 'Thank you for booking.\nConfirmation number: 81234567\nCourtyard by Marriott Cleveland Beachwood', subject: 'Reservation Confirmation #81234567 for Courtyard by Marriott Cleveland Beachwood', from: 'Marriott <reservations@res-marriott.com>', date: REF }, 'hotel');
  assert.equal(hotel.list.length, 1); assert.equal(hotel.b.conf, '81234567'); assert.equal(hotel.b.checkIn, ''); assert.ok(P.missingFields(hotel.b).includes('date'));
  const car = one({ text: 'Your reservation is confirmed.\nConfirmation Number: 1234567890\nVehicle Class: Midsize', subject: 'National Car Rental Reservation Confirmation', from: 'National <nationalcar@nationalcar.com>', date: REF }, 'car');
  assert.equal(car.list.length, 1); assert.equal(car.b.pickup, ''); assert.deepEqual(P.missingFields(car.b), ['date']);
  P.applyDate(car.b, '2026-11-02'); assert.equal(car.b.pickup, '2026-11-02T10:00');
});
test('missingFields: a complete booking lacks nothing, so nothing is ever looked up for it', () => {
  const full = { type: 'flight', airlineCode: 'UA', flightNo: '110', from: 'DEN', to: 'BOS', dep: '2026-11-02T20:15' };
  assert.deepEqual(P.missingFields(full), []);
  assert.deepEqual(P.missingFields({ ...full, flightNo: '', to: '' }), ['flightNo', 'to']);
  assert.deepEqual(P.missingFields({ ...full, dep: '2026-11-02' }), ['time']);
  assert.deepEqual(P.missingFields({ ...full, status: 'cancelled', flightNo: '' }), [], 'cancelled: nothing to fill');
  assert.deepEqual(P.missingFields({ type: 'hotel', name: 'Courtyard', checkIn: '2026-11-02', checkOut: '2026-11-04' }), []);
  assert.deepEqual(P.missingFields({ type: 'hotel', name: 'Hotel', checkIn: '', checkOut: '' }), ['name', 'date', 'checkOut']);
});

// ---- the Family calendar ----
const vev = (uid, title, start, end, extra = '') => `BEGIN:VCALENDAR\r\nVERSION:2.0\r\nBEGIN:VEVENT\r\nUID:${uid}\r\nDTSTAMP:20261001T000000Z\r\n${start}\r\n${end ? end + '\r\n' : ''}SUMMARY:${title}\r\n${extra}BEGIN:VALARM\r\nTRIGGER:-PT3H\r\nACTION:DISPLAY\r\nDESCRIPTION:Reminder\r\nEND:VALARM\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n`;
const ev1 = ics => P.eventsFromIcs(ics)[0];
test('calendar events are read: zones, UTC, all-day, repeats, our own, alarms ignored', () => {
  const a = ev1(vev('u1', 'Flight to Cleveland', 'DTSTART;TZID=America/New_York:20261102T160400', 'DTEND;TZID=America/New_York:20261102T175100'));
  assert.equal(a.start, '2026-11-02T16:04'); assert.equal(a.end, '2026-11-02T17:51'); assert.equal(a.allDay, false); assert.equal(a.title, 'Flight to Cleveland');
  const b = ev1(vev('u2', 'Hotel', 'DTSTART;VALUE=DATE:20261102', 'DTEND;VALUE=DATE:20261105'));
  assert.equal(b.allDay, true); assert.equal(b.day, '2026-11-02'); assert.equal(b.endDay, '2026-11-05');
  assert.equal(ev1(vev('u3', 'Class', 'DTSTART:20261102T160000', '', 'RRULE:FREQ=WEEKLY\r\n')).recurring, true);
  assert.equal(ev1(vev('abc@allison-travel', 'x', 'DTSTART:20261102T160000')).own, true);
  assert.equal(ev1(vev('u4', 'Escaped\\, name', 'DTSTART:20261102T160000', '', 'LOCATION:RDU\\nTerminal 2\r\n')).title, 'Escaped, name');
  assert.equal(P.eventsFromIcs('BEGIN:VCALENDAR\r\nEND:VCALENDAR\r\n').length, 0);
});
test('travel events are recognised from their words; other events are not', () => {
  const f = t => P.bookingFromEvent(ev1(vev('u', t, 'DTSTART;TZID=America/New_York:20261102T160400', 'DTEND;TZID=America/New_York:20261102T175100')));
  const cle = f('Flight to Cleveland');
  assert.equal(cle.type, 'flight'); assert.equal(cle.to, 'CLE'); assert.equal(cle.from, ''); assert.equal(cle.dep, '2026-11-02T16:04'); assert.equal(cle.arr, '2026-11-02T17:51'); assert.equal(cle.guess, true);
  const full = f('✈ F9 3073 RDU → CLE');
  assert.deepEqual([full.airlineCode, full.flightNo, full.from, full.to], ['F9', '3073', 'RDU', 'CLE']);
  assert.deepEqual([f('Frontier flight RDU-CLE').airlineCode, f('Frontier flight RDU-CLE').from, f('Frontier flight RDU-CLE').to], ['F9', 'RDU', 'CLE']);
  assert.equal(f('Frontier 3073 to Cleveland').flightNo, '3073');
  for (const t of ['Dentist', 'Flight school lesson', 'Dinner with Pat', 'Flight club meeting', 'Team sync']) assert.equal(f(t), null, t);
  assert.equal(P.bookingFromEvent(ev1(vev('abc@allison-travel', '✈ F9 3073 RDU → CLE', 'DTSTART:20261102T160000'))), null, 'our own events are not read back');
  const hotel = P.bookingFromEvent(ev1(vev('h', 'Courtyard Cleveland Beachwood', 'DTSTART;VALUE=DATE:20261102', 'DTEND;VALUE=DATE:20261105')));
  assert.equal(hotel.type, 'hotel'); assert.equal(hotel.checkIn, '2026-11-02'); assert.equal(hotel.checkOut, '2026-11-05');
  const car = P.bookingFromEvent(ev1(vev('c', 'National car rental pickup', 'DTSTART;TZID=America/New_York:20261102T180000', 'DTEND;TZID=America/New_York:20261105T120000')));
  assert.equal(car.type, 'car'); assert.equal(car.company, 'National'); assert.equal(car.pickup, '2026-11-02T18:00');
});
test('a city is an airport only when exactly one fits', () => {
  assert.equal(P.cityToCode('Cleveland'), 'CLE'); assert.equal(P.cityToCode('Raleigh'), 'RDU'); assert.equal(P.cityToCode('Orlando'), 'MCO');
  assert.equal(P.cityToCode('Washington'), ''); assert.equal(P.cityToCode('New York'), ''); assert.equal(P.cityToCode('Springfield'), '');
});
test('the same trip is recognised across email and calendar, and different trips are not', () => {
  const email = one(NODATE_MSG, 'flight').b;                                    // no day, 4:04 PM, RDU -> CLE
  const cal = P.bookingFromEvent(ev1(vev('u', 'Flight to Cleveland', 'DTSTART;TZID=America/New_York:20261102T160400')));
  assert.equal(P.sameFlightish(email, cal), true, 'undated email + calendar event: the airports and the time agree');
  assert.equal(P.sameFlightish({ ...email, depTime: '09:10' }, cal), false, 'another time');
  assert.equal(P.sameFlightish({ ...email, to: 'MCO' }, cal), false, 'another place');
  const dated = { ...email, dep: '2026-11-02T16:04' };
  assert.equal(P.sameFlightish(dated, cal), true); assert.equal(P.sameFlightish({ ...dated, dep: '2026-11-03T16:04' }, cal), false, 'another day');
  assert.equal(P.sameFlightish({ ...dated, flightNo: '3073' }, { ...cal, flightNo: '999', airlineCode: 'F9' }), false, 'another flight number');
  assert.equal(P.sameStay({ type: 'hotel', name: 'Courtyard by Marriott Cleveland Beachwood', checkIn: '2026-11-02', checkOut: '2026-11-05' }, { type: 'hotel', name: 'Courtyard Cleveland Beachwood', checkIn: '2026-11-02', checkOut: '2026-11-05' }), true);
  assert.equal(P.sameStay({ type: 'hotel', name: 'Courtyard Cleveland', checkIn: '2026-11-02', checkOut: '2026-11-05' }, { type: 'hotel', name: 'Hilton Boston', checkIn: '2026-11-02', checkOut: '2026-11-05' }), false);
  assert.equal(P.sameRental({ type: 'car', company: 'National', pickup: '2026-11-02T18:00' }, { type: 'car', company: 'National', pickup: '2026-11-02T18:00' }), true);
});

test('a hotel email from a booking platform is named and placed from its own words (Hilton via Cvent)', () => {
  const text = conf => ['ISSCR SYMPOSIUM', 'Dec 16, 2026 to Dec 18, 2026', 'Hilton San Diego Bayfront', '1 Park Boulevard', 'San Diego, CA, 92101', 'RESERVATION CONFIRMATION',
    'We are pleased to confirm your reservation at Hilton San Diego Bayfront. Below you will find details of your reservation.', 'Hotel confirmation:', conf, 'Date booked:', 'Oct 14, 2026',
    'Arrival date:', 'Dec 15, 2026', 'Departure date:', 'Dec 18, 2026', 'Rewards:', 'Hilton Honors 1234567890', 'Cancel Policy:', 'Upon checkin, an incidental deposit of $125 per night will be required.'].join('\n');
  for (const conf of ['Pending. Another email will be sent with your hotel number.', '3115096800']) {
    const r = P.parseEmail({ text: text(conf), subject: 'Hilton San Diego Bayfront Reservation Confirmation', from: 'Hilton Reservations <info@cvent.com>', date: Date.parse('2026-10-14T14:00:00Z'), id: 'h', threadId: 't' });
    assert.equal(r.bookings.length, 1);
    const b = r.bookings[0];
    assert.deepEqual([b.type, b.name, b.city, b.checkIn, b.checkOut], ['hotel', 'Hilton San Diego Bayfront', 'San Diego', '2026-12-15', '2026-12-18']);
    assert.equal(b.conf, /^\d+$/.test(conf) ? conf : '');
  }
  // the name comes from the subject when the body has no line for it
  const r2 = P.parseEmail({ text: 'Arrival date: Dec 15, 2026\nDeparture date: Dec 18, 2026\nHotel confirmation: 3115096800', subject: 'Hyatt Regency Boston Reservation Confirmation', from: 'noreply@cvent.com', date: Date.parse('2026-10-14T14:00:00Z'), id: 'h2', threadId: 't2' });
  assert.equal(r2.bookings[0].name, 'Hyatt Regency Boston');
});

test('an email whose plain-text part is only tracking links is read from its html (Cvent, for Hilton)', () => {
  const link = v => 'http://rlm.passkey.com/Tracking/track.do?token=' + Buffer.from('trkid=624088384~~~url=' + v).toString('base64') + '&hash=5A9787681ED76AA41C92F9A7B7F9E453';
  const rows = conf => [['Hotel confirmation:', conf], ['Date booked:', 'Oct 14, 2026'], ['Arrival date:', 'Dec 15, 2026'], ['Departure date:', 'Dec 18, 2026'], ['Room type:', 'Skyline Bay City View 1 King Bed']];
  const html = conf => `<html><body><table><tr><td><strong>Hilton San Diego Bayfront</strong><br/><span>1 Park Boulevard</span><br/><span>San Diego, CA, 92101</span></td></tr><tr><td><strong>RESERVATION CONFIRMATION</strong></td></tr><tr><td><table>${rows(conf).map(([a, b]) => `<tr><td><span>${a}</span></td><td><span>&nbsp;${b}</span></td></tr>`).join('')}</table></td></tr></table></body></html>`;
  const text = conf => `RESERVATION CONFIRMATION\n\nWe are pleased to confirm your reservation at ${link('Hilton San Diego Bayfront')}. Below you will find details of your reservation. If your travel plans change, please click here (https://book.passkey.com/entry?token=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJwYXlsb2FkIjoieXYwYWEwU0IrQVhrVG8xWXhhWm84SkpiRU4v&utm_source=71485).\n\n` + rows(conf).map(([a, b]) => `${a}\t ${link(b)}`).join('\n') + '\n';
  for (const conf of ['Pending. Another email will be sent with your hotel number.', '3115096800']) {
    const r = P.parseEmail({ html: html(conf), text: text(conf), subject: 'Hilton San Diego Bayfront Reservation Confirmation', from: 'Hilton Reservations <info@cvent.com>', date: Date.parse('2026-10-14T14:18:00Z'), id: 'c', threadId: 'c' });
    assert.equal(r.bookings.length, 1, 'the html has what the links hide');
    assert.deepEqual([r.bookings[0].name, r.bookings[0].checkIn, r.bookings[0].checkOut], ['Hilton San Diego Bayfront', '2026-12-15', '2026-12-18']);
  }
  // a plain-text part with real words in it still wins over a thinner html part
  const r2 = P.parseEmail({ html: '<p>Your hotel is booked</p>', text: 'Hotel reservation confirmation\nHilton San Diego Bayfront\nCheck-in: Dec 15, 2026\nCheck-out: Dec 18, 2026\nConfirmation number: 3115096800', subject: 'Your reservation confirmation', from: 'Hilton <noreply@hilton.com>', date: Date.parse('2026-10-14T14:18:00Z'), id: 'd', threadId: 'd' });
  assert.equal(r2.bookings[0].checkIn, '2026-12-15');
});

test('a Breeze confirmation: two flights, the airport by its new code, and a city name still means the old code', () => {
  const leg = (day, no, a, b, an, bn, t1, t2, from, to) => `<tr><td><p>Trip Details</p><p>Fare: Nicer</p><p>${day}</p><p>Flight ${no}</p><p>2h 10m</p><p>${a}</p><p>${b}</p><p>${an} (${from})</p><p>${bn} (${to})</p><p>${t1}</p><p>${t2}</p><p>${from}</p><p>${to}</p></td></tr>`;
  const html = `<html><body><table><tr><td><h2>Nicely done!</h2><p>Your flight reservation is confirmed.</p><p>Confirmation Number: ABCDEF</p></td></tr>`
    + leg('Nov 22, 2026', 'MX606', 'Raleigh/Durham', 'West Palm Beach', 'Raleigh-Durham International Airport', 'President Donald J. Trump International Airport', '02:46 pm', '04:56 pm', 'RDU', 'DJT')
    + leg('Nov 27, 2026', 'MX1550', 'West Palm Beach', 'Raleigh/Durham', 'President Donald J. Trump International Airport', 'Raleigh-Durham International Airport', '07:32 pm', '09:40 pm', 'DJT', 'RDU')
    + `<tr><td><p>Guest List</p><p>Pat Example</p><p>Seat:</p><p>12A</p></td></tr></table></body></html>`;
  const r = P.parseEmail({ html, text: '', subject: 'Nice! Your Breeze booking is confirmed. ABCDEF', from: 'Breeze Airways <noreply@flybreeze.com>', date: Date.parse('2026-10-14T13:23:00Z'), id: 'br', threadId: 'br' });
  assert.deepEqual(r.bookings.map(b => [b.airlineCode, b.flightNo, b.from, b.to, b.dep, b.arr, b.conf]), [
    ['MX', '606', 'RDU', 'DJT', '2026-11-22T14:46', '2026-11-22T16:56', 'ABCDEF'], ['MX', '1550', 'DJT', 'RDU', '2026-11-27T19:32', '2026-11-27T21:40', 'ABCDEF']]);
  assert.equal(P.AIRPORTS.DJT, 'West Palm Beach');
  assert.equal(P.cityToCode('West Palm Beach'), 'PBI', 'a city still means the one code it always meant');
});

test('a flight\'s airline and number tidied: the name to its code, the code out of the number', () => {
  const t = (c, n, name) => P.tidyFlight(c, n, name);
  assert.deepEqual(t('FRONTIER', 'F93073'), { code: 'F9', no: '3073' }, 'typed in the edit sheet as the name and the whole number');
  assert.deepEqual(t('Frontier', 'F9 3073'), { code: 'F9', no: '3073' });
  assert.deepEqual(t('F9', '3073'), { code: 'F9', no: '3073' }, 'already right: as it was');
  assert.deepEqual(t('', 'UA 1234'), { code: 'UA', no: '1234' });
  assert.deepEqual(t('ua', '01234'), { code: 'UA', no: '1234' });
  assert.deepEqual(t('Some Air', '3073', 'Frontier'), { code: 'F9', no: '3073' }, 'the airline\'s name when the code is not one');
  assert.deepEqual(t('B6', '6123'), { code: 'B6', no: '6123' }, 'a number starting with digits keeps them');
  assert.deepEqual(t('Nowhere Air', '3073'), { code: 'Nowhere Air', no: '3073' }, 'what can\'t be made out stays as given');
});

// Airbnb, in the shapes of its November 2026 emails (made up: no real listing, host or code). Its confirmation carries
// schema.org JSON-LD, read first; what follows is what has to be read from the words.
const ABNB_REF = Date.parse('2026-11-23T19:38:38Z');
const ABNB_FOOT = '\n\nGet the app.\n\nAirbnb, Inc.\n888 Brannan St\nSan Francisco, CA 94103\n';
test('an Airbnb confirmation read from its words: the listing, the city, the two columns of dates, the code; not Airbnb\'s own address', () => {
  const text = 'YOU’RE ALL SET FOR SAVANNAH\n\nhttps://www.airbnb.com/rooms/1?src=x\n\nHARBOUR VIEW LOFT, BRIGHT | QUIET https://www.airbnb.com/users/profile/1\n\n'
    + 'Entire home/apt hosted by Sam & Alex\n\nCheck-in Checkout\n\nFri, Nov 27 Sun, Nov 29\n\nAfter 4:00 PM By 10:00 AM\n\nGUESTS\n2 adults\n\n'
    + 'PRICE BREAKDOWN\n\n$200.00 x 2 nights $400.00\n\nGET IN TOUCH WITH AIRBNB\nConfirmation code: HMTEST1234' + ABNB_FOOT;
  const { list, b } = one({ text, subject: 'Confirmed: Your November 27 – 29 trip, here’s your Airbnb receipt', from: 'Airbnb <automated@airbnb.com>', date: ABNB_REF }, 'hotel');
  assert.equal(list.length, 1);
  assert.equal(b.name, 'Harbour View Loft, Bright | Quiet', 'the listing, out of capitals');
  assert.equal(b.city, 'Savannah', 'from "You\'re all set for", not the footer\'s San Francisco');
  assert.equal(b.address, '');
  assert.equal(b.conf, 'HMTEST1234');
  assert.deepEqual([b.checkIn, b.checkInTime, b.checkOut, b.checkOutTime], ['2026-11-27', '16:00', '2026-11-29', '10:00']);
});
test('an Airbnb host message about a stay: the same listing and dates (the subject\'s own capitals), so it lands on the same stay', () => {
  const text = 'RESERVATION FOR HARBOUR VIEW LOFT, BRIGHT | QUIET, NOV 27 – 29\n\n   SAM & ALEX\n\n   Host\n\n   Sounds good, see you then.\n\n'
    + 'HARBOUR VIEW LOFT, BRIGHT | QUIET\n\nCondo - Entire home/apt hosted by Sam & Alex\n\nCheck-in Checkout\n\nFRIDAY SUNDAY\n\n'
    + 'November 27, 2026 November 29, 2026\n\n4:00 PM 10:00 AM\n\nGUESTS\n\n2 adults' + ABNB_FOOT;
  const { b } = one({ text, subject: 'RE: Reservation for Harbour View Loft, Bright | Quiet, Nov 27 – 29', from: 'Airbnb <express@airbnb.com>', date: ABNB_REF }, 'hotel');
  assert.equal(b.name, 'Harbour View Loft, Bright | Quiet');
  assert.deepEqual([b.checkIn, b.checkInTime, b.checkOut, b.checkOutTime], ['2026-11-27', '16:00', '2026-11-29', '10:00']);
  assert.ok(P.sameStay(b, { type: 'hotel', conf: 'HMTEST1234', name: 'Harbour View Loft, Bright | Quiet', checkIn: '2026-11-27', checkOut: '2026-11-29' }), 'the confirmation\'s stay');
});
test('an Airbnb stay with a label each (older emails), and a request that was never accepted is not a stay', () => {
  const { b } = one({ text: 'Reservation confirmed\nYou\'re going to Big Bear!\nPine Cabin\nEntire home hosted by Jo\nCheck In\nFri, Jun 19\n3:00 PM\nCheck Out\nSun, Jun 21\n11:00 AM\nConfirmation code\nHMOLD12345' + ABNB_FOOT,
    subject: 'Reservation confirmed for Big Bear', from: 'automated@airbnb.com', date: Date.parse('2026-06-01') }, 'hotel');
  assert.deepEqual([b.name, b.city, b.conf, b.checkIn, b.checkInTime, b.checkOut, b.checkOutTime], ['Pine Cabin', 'Big Bear', 'HMOLD12345', '2026-06-19', '15:00', '2026-06-21', '11:00']);
  const req = one({ text: 'Check-in Checkout\nJun 19 Jun 21', subject: 'Reservation request at Pine Cabin for Jun 19 - 21, 2026', from: 'express@airbnb.com', date: Date.parse('2026-06-01') });
  assert.equal(req.r.bookings.length, 0);
});
test('an Airbnb confirmation with JSON-LD is still read from it (its address included)', () => {
  const html = `<html><head><script type="application/ld+json">${JSON.stringify({ '@context': 'http://schema.org', '@type': 'LodgingReservation', reservationNumber: 'HMTEST1234',
    reservationStatus: 'http://schema.org/ReservationConfirmed', reservationFor: { '@type': 'LodgingBusiness', name: 'Harbour View Loft', address: { '@type': 'PostalAddress', streetAddress: '1 Bay St', addressLocality: 'Savannah', addressRegion: 'GA' } },
    checkinDate: '2026-11-27T16:00', checkoutDate: '2026-11-29T10:00' })}</script></head><body>You’re all set</body></html>`;
  const { b } = one({ html, subject: 'Confirmed: Your November 27 – 29 trip', from: 'automated@airbnb.com', date: ABNB_REF }, 'hotel');
  assert.equal(b.guess, false); assert.equal(b.name, 'Harbour View Loft'); assert.equal(b.city, 'Savannah'); assert.equal(b.checkOut, '2026-11-29');
});

console.log(n + ' passed');
