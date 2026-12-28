// Website forms -> Zoho CRM webforms (no API key; ids from
// "TNHW Community Members/CRM Sync/Website forms/Website webforms spec.md").
(function () {
  var URL = 'https://crm.zoho.com/crm/WebToLeadForm';
  var COMMON = { actionType: 'TGVhZHM=', returnURL: 'null', zc_gad: '', 'aG9uZXlwb3Q=': '', wFaTrisJS: 'true', 'Lead Status': 'Not Contacted' };
  var IDS = {
    join: { xnQsjsdp: 'd6b1bf1e0c1c61411d2c8fbea3611dbbd2da4a596341439a9a6336bd82fe7f59', xmIwtLD: 'f27e20998fcf26ed4ea1c5387c1d1b1aec00acde6a0edc2728225811983b42db5d6ef3fb0d6433623d0065e646b483fd', LEADCF7: 'Join' },
    volunteer: { xnQsjsdp: '955ded3bf0678d05204853ec61be5fb3ca58152ab79885d21d0e1baca317a8a6', xmIwtLD: '351269fca98878a238e5652439f757bd30561fb109ae6af1fee5e38438f4a864b9a9b60771a92a915a870df7b0e43f52', LEADCF7: 'Volunteer', LEADCF2: 'On Hold' },
    sponsors: { xnQsjsdp: '9449550bace1d44dbae310e5495fa2b69a78736b41f36f17fc3d6076324c6688', xmIwtLD: '6b85d5d1443b32d9c79e8edcbef5a3e5a705c118fda4cfc104287207f8e8cda566d232c1bb4c91d7a21b52b6e893ff51', LEADCF7: 'Sponsor', LEADCF2: 'On Hold' }
  };
  var HELP = { housekeeping: 'Patrolling', response: 'Patrolling', virtual: 'Camera monitoring', captain: 'Street captain', other: 'Other' };
  var SUPPORT = { money: 'Monthly contribution', once: 'Once-off donation', kind: 'Goods or services', offer: 'A discount for members' };

  function val(f, n) { var e = f.elements[n]; return e ? String(e.value || '').trim() : ''; }
  function all(f, n) { return Array.prototype.map.call(f.querySelectorAll('[name="' + n + '"]:checked'), function (e) { return e.value; }); }
  function uniq(a) { return a.filter(function (x, i) { return x && a.indexOf(x) === i; }); }
  var GROUPS = ['Catherine Estate', 'Constantia Road', 'Durbanville Country Estate', 'Eldorado Road', 'Fairtrees Park', 'Felicia Street', 'Krisant Street', 'Lynwood Road', 'Merry Rocks Close', 'Oudewerf Close', 'Pioneer Road', 'Roosmaryn Street', 'Sunset Close', 'Tara Road', 'Uitsig Road', 'Verbena Road', 'Werda Road'];
  function street(f) { var s = val(f, 'street'); return s === 'Other street' ? '' : s; }
  var INSIDE = { 'Constantia Mews': 'Constantia Road', 'Catherine Way': 'Catherine Estate' };
  function group(f) { var s = street(f); return INSIDE[s] || (GROUPS.indexOf(s) >= 0 ? s : ''); }
  function streetAddr(f) { var s = street(f); return INSIDE[s] ? s + ', ' + INSIDE[s] : s; }
  function splitName(full) { var p = full.split(/\s+/); var first = p.shift() || ''; return [first, p.join(' ') || first]; }

  var BUILD = {
    join: function (f, add) {
      add('First Name', val(f, 'first')); add('Last Name', val(f, 'last'));
      add('Email', val(f, 'email')); add('Mobile', val(f, 'mobile'));
      add('Address - Flat / House No./ Building / Apartment Name', (val(f, 'house') + ' ' + (streetAddr(f) || val(f, 'otherstreet'))).trim());
      if (group(f)) add('LEADCF3', group(f));
      var t = (f.querySelector('[name="tenure"]:checked') || {}).value;
      if (t) add('LEADCF4', t === 'own' ? 'Owner' : 'Tenant');
      uniq(all(f, 'help').map(function (h) { return HELP[h]; })).forEach(function (h) { add('LEADCF5', h); });
    },
    volunteer: function (f, add) {
      add('First Name', val(f, 'first')); add('Last Name', val(f, 'last'));
      add('Email', val(f, 'email')); add('Mobile', val(f, 'mobile'));
      if (group(f)) add('LEADCF3', group(f));
      uniq(all(f, 'role').map(function (h) { return HELP[h]; })).forEach(function (h) { add('LEADCF5', h); });
      var where = (val(f, 'house') + ' ' + (streetAddr(f) || 'other street')).trim();
      add('LEADCF6', ('Lives at ' + where + '. ' + val(f, 'availability')).slice(0, 255));
    },
    sponsors: function (f, add) {
      var n = splitName(val(f, 'contact'));
      add('First Name', n[0]); add('Last Name', n[1]);
      add('Email', val(f, 'email')); add('Mobile', val(f, 'phone')); add('Company', val(f, 'business'));
      var ways = all(f, 'help').map(function (h) { return SUPPORT[h]; });
      add('Description', ((ways.length ? 'Interested in: ' + ways.join(', ') + '. ' : '') + val(f, 'message')).trim());
    }
  };

  function showError(form, msg) {
    var p = form.querySelector('.form-error') || document.createElement('p');
    p.className = 'form-error'; p.setAttribute('role', 'alert'); p.textContent = msg; form.appendChild(p);
  }

  document.querySelectorAll('form[data-form]').forEach(function (form) {
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var kind = form.getAttribute('data-form');
      if (!IDS[kind]) { showError(form, 'This form is not connected yet. Please email info@taranhw.co.za.'); return; }
      if (kind !== 'sponsors' && !val(form, 'email') && !val(form, 'mobile')) { showError(form, 'Please give an email address or a cellphone number.'); return; }
      var fd = new FormData();
      var add = function (k, v) { fd.append(k, v); };
      Object.keys(COMMON).forEach(function (k) { add(k, COMMON[k]); });
      Object.keys(IDS[kind]).forEach(function (k) { add(k, IDS[kind][k]); });
      BUILD[kind](form, add);
      add('LEADCF56', 'on');
      var btn = form.querySelector('[type="submit"]'); if (btn) btn.disabled = true;
      fetch(URL, { method: 'POST', body: fd, cache: 'no-cache' })
        .then(function (r) { return r.json().then(function (d) { return r.ok && d.actionsubmit === 'Splash Message'; }); })
        .catch(function () { return false; })
        .then(function (ok) {
          if (btn) btn.disabled = false;
          if (!ok) { showError(form, 'Sorry, that did not send. Please try again, or email info@taranhw.co.za.'); return; }
          var box = form.closest('[data-when="form"]');
          var sent = box && box.parentNode.querySelector('[data-when="sent"]');
          if (box && sent) { box.hidden = true; sent.hidden = false; sent.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
        });
    });
  });
})();
