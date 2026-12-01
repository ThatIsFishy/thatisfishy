// Adds "Coming soon" to the editor's Insert menu (for a text that is partly ready).
// Use one at the end of a long text to show that it continues later. It writes
// {{notice:coming}} or {{notice:empty}} (with the message after a bar, if you add one), which the site turns into the card.
(function () {
  if (!window.CMS || typeof window.CMS.registerEditorComponent !== 'function') return;
  function make(id, label, kind) {
    window.CMS.registerEditorComponent({
      id: id,
      label: label,
      fields: [{ name: 'message', label: 'Message (optional)', widget: 'string', required: false }],
      pattern: new RegExp('^\\{\\{notice:' + kind + '(?:\\|([^}]*))?\\}\\}$'),
      fromBlock: function (m) { return { message: (m[1] || '').trim() }; },
      toBlock: function (o) { return '{{notice:' + kind + (o.message ? '|' + o.message.replace(/[}\n]/g, ' ') : '') + '}}'; },
      // The preview is wrapped in <fishy>: the CMS turns PASTED elements of the preview's first tag into this
      // component, so a <p> here made every pasted paragraph a "Coming soon" box. <fishy> never appears in pasted text.
      toPreview: function (o) { return '<fishy style="display:block;text-align:center"><b>' + label + '</b><br>' + (o.message || '') + '</fishy>'; },
    });
  }
  make('notice-coming', 'Coming soon', 'coming');
})();
