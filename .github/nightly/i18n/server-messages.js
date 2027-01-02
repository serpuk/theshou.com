// English sentences the backend (shou-backend) sends to the translated service pages; T.s() looks them up. {x} = a value in the sentence.
// A new one there: add it here and to every assets/i18n/places.<lang>.js. Untranslated = shown in English. Admin-only messages stay out.
module.exports = {
  places: [
    // api/account.js
    'Sign-in is not switched on yet.', 'Please enter a valid email address.', 'Too many sign-in emails. Please try again in a few minutes.',
    'This sign-in link is no longer valid. Please ask for a new one.', 'Sign-in is not available right now. Please try again later.',
    'This sign-in link has already been used. Please ask for a new one.', 'Please sign in.', 'Could not load your places.', 'Could not load your account.',
    'Place not found.', 'This place is not on your account.', 'Type the place\'s name exactly to confirm.', 'Could not open that dashboard.',
    'This hotel has billing records or a running subscription: contact us to remove it.', 'Add the hotel\'s city and number of rooms in its dashboard first.',
    'That did not work. Please try again.', 'No billing account yet.', 'Could not read your service fees. Please try again.',
    'Only apartments have a plan: a hotel is priced by its rooms.',
    // billing-flow.js, account-checkout.js, vat.js
    'The EU VAT-number check (VIES) is not answering right now — please try again in a few minutes.', 'The EU VAT register (VIES) does not confirm this VAT number. Please check it.',
    'The switch could not be scheduled with the payment provider. Please try again.', 'Billing is not switched on yet.', 'Please save your billing details first — we need them for the invoice.',
    'Your payment method is already set up.', 'This place is a draft: it is not live, so there is nothing to pause.',
    'Set up payment in the Account tab first: a live place is billed (your free trial starts then).', 'This place is on another billing account.',
    'The payment for the rest of the year could not be started. The place stays a draft; please try again.', 'The payment for the rest of the year could not be started. Your place stays paused; please try again.',
    'The payment for the rest of the year could not be started. The plan is unchanged; please try again.', 'This apartment is a draft: you choose its plan when it goes live.',
    'This apartment is paused: make it live first, then change its plan.', 'Please give the name the invoice should be made out to.', 'Please give the street and number.', 'Please give the city.',
    'That invoice email does not look valid.', 'A UK VAT number is GB followed by 9 digits (e.g. GB123456789). Leave it blank if your company is not VAT-registered.',
    'Outside Belgium shou is for businesses: please add your company\'s VAT number.', 'That does not look like an EU VAT number.',
    // place-actions.js, paid-places.js, billing-account.js
    'Its subscription is running: close it instead.', 'We set this hotel up for you: contact us to close it.', 'Could not check its invoices.', 'It has invoices, which we keep: contact us to remove it.',
    'It has invoices, so it can’t be deleted: pause it to take it offline and stop paying.', 'Advanced · apartment {n}', 'Basic · apartment {n}',
    // places-account.js attention
    'Payment overdue: update the payment method', 'Start the free trial to put the guest page online', '1 guest request waiting', '{n} guest requests waiting', 'Finish the payment setup', 'Your apartment account',
    'Draft: not published yet', 'Over this month\'s AI answers ({used} of {limit}): extra answers are billed', '{pct}% of this month\'s AI answers used', '{pct}% of this month\'s AI searches used',
    'AI search paused for guests until next month (monthly limit reached)', 'Free trial ends today', 'Free trial ends in 1 day', 'Free trial ends in {n} days',
    // place-add.js
    'Too many new places in an hour. Please try again later.', 'Please add the hotel\'s name, city and number of rooms.', 'Please add the name of your place.', 'Paste a link to your place, or choose what it is.',
    'That doesn\'t look like a web address. Paste the full link, e.g. https://…', 'That link is not a public web address.', 'Could not add it. Please try again.',
    'We couldn\'t read that link, so we can\'t tell what kind of place it is. Choose what it is below to start without it.', 'We couldn\'t tell what kind of place this is. Choose what it is below.',
    'Shou has no guest page for coworking spaces yet, but your team can have a tip page: choose “Any other place” below.', 'Shou has no guest page for student residences yet, but your team can have a tip page: choose “Any other place” below.',
    'Tip pages are not switched on yet.', 'Tip pages for this kind of place open soon. Please try again later.', 'Up to {n} tip pages per account. Write to hello@theshou.com for more.',
    // tip-venue.js, venue-dashboard.js, fee-account.js
    'Please open this place again from Your places.', 'Too many requests. Please try again in a minute.', 'Choose what kind of place it is.',
    'The review link must be a Google link, e.g. https://g.page/r/…/review or your Google Maps link.', 'Choose how tips are shared.', 'One of these teams or people is no longer on your page. Save your team first.',
    'Use whole percentages.', 'The shares add up to {n} %. They must make exactly 100 %.', 'Could not save. Please try again.', 'Change this in your apartments dashboard.', 'Type the address first.',
    'We could not find that address. Add the postcode and city.', 'Tick "agreed to show their photo" for each photo, or remove it.', 'Give {name}’s team a name, or choose another team for them.', 'Show at least one team.',
    'Please choose a JPEG, PNG or WebP image.', 'That image is too large. Please try a smaller one.', 'Could not store that image.', 'Online tips aren’t open for your place yet.', 'Online tips aren’t switched on yet.',
    'Add your company and VAT details first: theshou.com/signin, tab Account.', 'Could not disconnect. Please try again.', 'Could not read your tips. Please try again.', 'Type the place’s name exactly to confirm.',
    'Could not check its tips. Please try again.', 'This place has tip records, so it can’t be deleted. Pause it instead.', 'Could not delete it. Please try again.',
    // hotel-portal.js + hotel-billing.js cleanSignup: the hotel sign-up form (hotels/apply.html)
    'Too many attempts — please try again in a minute.', 'Hotel name, your name and the city are required.', 'Please enter the number of rooms.', 'Could not create your account — please try again, or email hotels@theshou.com.',
    // hotel-pricing.js: the room bands on the next invoice
    'Up to 20 rooms', '21–60 rooms', '61–150 rooms', '151–300 rooms', 'More than 300 rooms',
    // tip-venues.js: kinds and teams
    'Restaurant', 'Café', 'Bar', 'Nightclub', 'Hair or beauty salon', 'Massage or spa', 'Other place', 'Host', 'Cleaning', 'Kitchen', 'Floor', 'Door', 'Cloakroom', 'DJ', 'Stylists', 'Colour', 'Therapists', 'Reception', 'The whole team',
  ],
  // hotel-portal.js, hotel-requests.js (problem kinds), pms.js, vat.js, billing-door.js
  hotel: [
    // a pick's photo from a link (apt.js / hotel-portal.js photo_from_link)
    'We couldn’t use that link. Paste the address of the photo itself (JPEG, PNG or WebP, up to 3 MB).', 'Too many photos at once. Please wait a minute.',
    'Too many attempts — please try again in a minute.', 'This sign-in link is no longer valid. Please request a new one.', 'Legal company name is required.', 'Please give the full registered address.',
    'That invoice email does not look valid.', 'The EU VAT-number check (VIES) is not answering right now — please try again in a few minutes.',
    'The EU VAT register (VIES) does not confirm this VAT number. Please check it.', 'Please complete your billing details first — we need them for the invoice.', 'Billing is not switched on yet.',
    'Your subscription is already running.', 'Please enter the number of rooms.', 'For more than 300 rooms we make you a quote — write to hotels@theshou.com and we will set it up.',
    'Please choose a JPEG, PNG or WebP image.', 'That image is still too large — please try a smaller one.', 'Could not store that image.', 'Too many tries in a minute — please wait a moment.',
    'Add your website address first.', 'Your website blocks automated reading, so we can’t fill this in for you — please add the details yourself.', 'That address is not a public website.',
    'That address is not a web page.', 'We could not reach your website. Check the address and try again.', 'Too many in a minute — please wait a moment.',
    'Up to {n} hotels per account — write to hotels@theshou.com for more.', 'Could not add the hotel — please try again.', 'Choose what to copy and to which hotels.',
    'Your guest page isn’t live yet — ask us to enable it.', 'Enter the guest’s email address.', 'Confirm that your guest agreed to receive this email.',
    'Choose an arrival date from today up to a year ahead.', 'Choose a departure date after the arrival, at most {n} nights later.', 'Too many in a minute — please try again shortly.',
    'Not switched on yet — please try again later.', 'Daily limit reached — please try again tomorrow or paste the message yourself.', 'Could not save — please try again.',
    'The webhook must be an https:// address.', 'That address can’t be used: {reason}.', 'Save a webhook address first.', 'The review link must start with https://',
    'Online tips aren’t available for your hotel yet.', 'Could not save. Please try again.', 'Online tips aren’t switched on yet.', 'Only Mews can be connected for now — other systems are coming.',
    'The Mews connection isn’t switched on yet.', 'That doesn’t look like a Mews access token.', 'Guest arrivals are visible to the hotel only.', 'The Mews connection isn’t switched on.',
    'Reconnect Mews: the saved token can’t be read.', 'Hotel name, your name and the city are required.', 'Please enter a valid email address.', 'Add your booking link (https://…) for the code to show.',
    'The booking link must be a full https:// address.', 'Links to another tipping service can no longer be added. Guests can tip on your page instead: connect Mollie above.',
    'Billing for all your places is now in your account: sign in at theshou.com/signin, then open Account to start your free trial.',
    'A UK VAT number is GB followed by 9 digits (e.g. GB123456789). Leave it blank if your company is not VAT-registered.', 'Outside Belgium shou is for businesses: please add your company\'s VAT number.',
    'That does not look like an EU VAT number.', 'Heating / AC', 'Water / plumbing', 'Electricity', 'TV / appliance', 'Bathroom', 'Lock / keys', 'Cleanliness', 'Noise', 'Other', 'Wi-Fi',
  ],
  // apt.js (the host's own actions)
  apartments: [
    // a pick's photo from a link (apt.js / hotel-portal.js photo_from_link)
    'We couldn’t use that link. Paste the address of the photo itself (JPEG, PNG or WebP, up to 3 MB).', 'Too many photos at once. Please wait a minute.',
    'Choose an arrival date from today up to a year ahead.', 'Confirm that your guest agreed to receive this email.', 'Could not check this apartment’s invoices. Please try again.',
    'Could not copy the preview.', 'Could not read enough from that link. Paste the listing description text instead.', 'Could not read that listing just now. Try pasting the description text.',
    'Could not reset.', 'Could not save — please try again.', 'Could not store that image.', 'Could not understand that listing. Paste the description text instead.',
    'Daily limit reached — please try again tomorrow or paste the message yourself.', 'Departure dates aren’t switched on yet — leave the departure empty for now.', 'Enter the guest’s email address.',
    'Import is not switched on yet.', 'Paste the link to your Airbnb or Booking.com listing.', 'Please choose a JPEG, PNG or WebP image.',
    'Publish this apartment first — guests can only open a live guide.', 'Start your free trial in your account to publish — theshou.com/signin, then Account. Your first 14 days are free.',
    'That image is still too large — please try a smaller one.', 'That link is not a public web address.', 'The billing account could not be updated. Please try again.',
    'This apartment has invoices, so it can’t be deleted. Unpublish it to take it offline and stop paying.', 'This preview has expired.', 'This preview is no longer available.',
    'This sign-in link has already been used. Please request a new one.', 'This sign-in link is no longer valid. Please request a new one.', 'Tips aren’t switched on for apartments yet.',
    'Too many imports — please try again shortly.', 'Too many in a minute — please try again shortly.', 'Too many requests — please try again shortly.',
    'Too many sign-in emails. Please try again shortly.', 'Choose a departure date after the arrival, at most {n} nights later.',
  ],
};
