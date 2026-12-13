'use strict';

(() => {
  const form = document.getElementById('book-request-form');
  const status = document.getElementById('book-request-status');
  const button = form.querySelector('button[type="submit"]');
  const type = form.elements.namedItem('request');
  const details = form.elements.namedItem('details');
  const book = form.elements.namedItem('book');

  function syncFields() {
    const custom = type.value === 'custom';
    document.getElementById('request-book-field').hidden = custom;
    document.getElementById('request-photos-field').hidden = !custom;
    details.required = custom;
  }

  type.addEventListener('change', syncFields);
  syncFields();
  document.addEventListener('ekguru:book-catalogue', event => {
    const previous = book.value;
    book.replaceChildren(book.options[0]);
    for (const product of event.detail) {
      if (![...book.options].some(option => option.value === product.title)) book.add(new Option(product.title, product.title));
    }
    if ([...book.options].some(opt => opt.value === previous)) book.value = previous;
    else book.selectedIndex = 0;
  });

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (button.disabled) return;
    if (!window.EkGuruIntake?.ready()) {
      status.textContent = 'The online form is temporarily unavailable. Please use the Order support link below.';
      return;
    }

    const data = new FormData(form);
    const custom = type.value === 'custom';
    const description = details.value.trim();
    if (custom && !description) {
      status.textContent = 'Tell us what you would like in the custom book.';
      details.focus();
      return;
    }

    const subject = custom ? 'Personalized Hindi PDF' : String(data.get('book'));
    const message = [
      'Age group: ' + data.get('age'),
      'Language: ' + data.get('language'),
      custom ? 'Family photo preference: ' + data.get('photos') : '',
      description ? 'Book preferences: ' + description : '',
    ].filter(Boolean).join('\n');

    button.disabled = true;
    form.setAttribute('aria-busy', 'true');
    status.textContent = 'Sending your request…';
    try {
      const saved = await window.EkGuruIntake.submit('contact', {
        name: String(data.get('name')).trim(),
        email: String(data.get('email')).trim(),
        subject,
        topic: custom ? 'Custom Hindi PDF' : 'Hindi PDF interest',
        message,
        page: 'https://ekguru.shop/books/',
      }, data.get('consent') === 'on', data.get('website'));
      if (!saved.ok) {
        status.textContent = saved.error || 'Your request could not be saved. Please try again.';
        return;
      }
      form.reset();
      syncFields();
      status.textContent = 'Request received. Your reference is ' + saved.reference + '.';
    } catch {
      status.textContent = 'Your request could not be sent. Please try again or contact EkGuru through the support link below.';
    } finally {
      button.disabled = false;
      form.removeAttribute('aria-busy');
    }
  });
})();

(() => {
  const form = document.getElementById('payment-link-request');
  const status = document.getElementById('payment-link-status');
  const submit = form.querySelector('[type="submit"]');
  const phoneField = form.elements.namedItem('phone');
  const productPicker = document.getElementById('payment-link-product');
  let selection;

  document.addEventListener('ekguru:payment-link-selection', event => {
    const {product, resetForm} = event.detail;
    selection = product;
    if (resetForm) form.reset();
    form.hidden = !selection;
    submit.disabled = !selection;
    status.textContent = '';
  });

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (!selection || submit.disabled) return;
    if (!window.EkGuruIntake?.ready()) {
      status.textContent = 'Payment link requests are temporarily unavailable. Please try again later.';
      return;
    }

    const phone = phoneField.value.replace(/[\s()-]/g, '');
    if (!/^\+[1-9]\d{6,14}$/.test(phone)) {
      status.textContent = 'Enter a phone number with a country code, such as +91 for India.';
      phoneField.focus();
      return;
    }
    const fields = new FormData(form);
    const message = [
      'Request type: Payment link',
      'Product ID: ' + selection.id,
      'Book or bundle: ' + selection.title,
      'Phone: ' + phone,
      Number.isSafeInteger(selection.amountMinor)
        ? 'Catalogue price: USD ' + (selection.amountMinor / 100).toFixed(2)
        : 'Catalogue price: unavailable at time of request',
      'Preferred payment currency: ' + document.getElementById('display-currency').value,
    ].join('\n');

    submit.disabled = true;
    productPicker.disabled = true;
    form.setAttribute('aria-busy', 'true');
    status.textContent = 'Saving your payment link request…';
    try {
      const saved = await window.EkGuruIntake.submit('contact', {
        name: String(fields.get('name')).trim(),
        email: String(fields.get('email')).trim(),
        subject: selection.title,
        topic: 'Hindi PDF interest',
        message,
        page: 'https://ekguru.shop/books/',
      }, fields.get('consent') === 'on', fields.get('website'));
      if (!saved.ok) {
        status.textContent = saved.error || 'Your request could not be saved. Please try again.';
        return;
      }
      form.reset();
      form.hidden = true;
      status.textContent = 'Request received. EkGuru will email your payment link after confirming your order. Your reference is ' + saved.reference + '.';
      status.focus();
    } catch {
      status.textContent = 'Your request could not be sent. Please try again.';
    } finally {
      form.removeAttribute('aria-busy');
      submit.disabled = form.hidden;
      productPicker.disabled = false;
    }
  });
})();
