// Adds "Tool" to the editor's Insert menu (articles and stories): a small tool card in the text, linking to
// the tool ("Try it →"). It writes {{tool:size}} on its own line, which the site turns into the card
// (src/lib/remark-tools.mjs). When a new tool is added to the site, its name is added to this list.
(function () {
  if (!window.CMS || typeof window.CMS.registerEditorComponent !== 'function') return;
  window.CMS.registerEditorComponent({
    id: 'tool-card',
    label: 'Tool',
    fields: [{
      name: 'tool', label: 'Which tool', widget: 'select', default: 'size',
      options: [
        { label: "Tank size", value: "size" },
        { label: "Nitrogen cycle", value: "cycle" },
        { label: "Substrate", value: "substrate" },
        { label: "Water change", value: "water-change" },
        { label: "Tank weight", value: "weight" },
        { label: "Heater size", value: "heater" },
        { label: "Filter flow", value: "filter" },
        { label: "Maintenance list", value: "maintenance" },
        { label: "DIY fertiliser", value: "fertiliser" },
        { label: "Parameter graphs", value: "graphs" },
        { label: "Shopping list", value: "shopping" },
        { label: "Fish and plant helper", value: "species" },
        { label: "Unit converter", value: "units" },
        { label: "CO2 from pH and KH", value: "co2" },
        { label: "Electricity cost", value: "electricity" }
      ],
    }],
    pattern: /^\{\{tool:([a-z0-9-]+)\}\}$/,
    fromBlock: function (m) { return { tool: m[1] }; },
    toBlock: function (o) { return '{{tool:' + (o.tool || 'size') + '}}'; },
    // wrapped in <fishy> (see notice-component.js): pasted text never turns into this component
    toPreview: function (o) { return '<fishy style="display:block;text-align:center;border:2px solid #2C7A57;border-radius:6px;padding:.6rem;background:#DDEFE4"><b>Tool card</b><br>' + (o.tool || '') + '</fishy>'; },
  });
})();
