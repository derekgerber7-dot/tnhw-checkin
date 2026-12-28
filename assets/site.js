// Form handling for the TNHW site. Each form posts to a Zoho CRM webform
// (no API key needed). Until a form's CRM target is set in FORMS below,
// the form shows a "not connected yet" message instead of pretending to send.
(function () {
  var FORMS = {
    // join: { action: 'https://crm.zoho.com/crm/WebForm', hidden: {...}, map: {...} },
    // volunteer: { ... }
  };

  document.querySelectorAll('form[data-form]').forEach(function (form) {
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var cfg = FORMS[form.getAttribute('data-form')];
      var box = form.closest('[data-when="form"]');
      var sent = box && box.parentNode.querySelector('[data-when="sent"]');
      if (!cfg) {
        var p = form.querySelector('.form-error') || document.createElement('p');
        p.className = 'form-error';
        p.textContent = 'This form is not connected yet. Please email info@taranhw.co.za for now.';
        form.appendChild(p);
        return;
      }
      var fd = new FormData();
      Object.keys(cfg.hidden || {}).forEach(function (k) { fd.append(k, cfg.hidden[k]); });
      Object.keys(cfg.map || {}).forEach(function (field) {
        var vals = new FormData(form).getAll(field);
        if (vals.length) fd.append(cfg.map[field], vals.join(', '));
      });
      fetch(cfg.action, { method: 'POST', mode: 'no-cors', body: fd }).then(function () {
        if (box && sent) { box.hidden = true; sent.hidden = false; sent.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
      }).catch(function () {
        alert('Sorry, that did not send. Please try again or email info@taranhw.co.za.');
      });
    });
  });
})();
