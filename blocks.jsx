// ---- Blocks: paragraph, heading, image, table, graph ----
// Backward-compat: if a section has no `blocks`, treat its `body` text as one block.

function uidBlock() { return "bk-" + Math.random().toString(36).slice(2, 9); }

// Converts a value to safe innerHTML. HTML strings pass through (sanitized);
// plain text is HTML-escaped so it renders literally.
function richHtml(text) {
  if (!text) return "";
  if (!/<[a-z]/i.test(text)) {
    return text
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/\n/g, "<br>");
  }
  // Sanitize: keep only safe inline/block tags, strip all attributes
  const SAFE = new Set(["b","i","u","s","strong","em","sup","sub","br","div","p","span"]);
  const walk = el => {
    [...el.childNodes].forEach(node => {
      if (node.nodeType !== Node.ELEMENT_NODE) return;
      walk(node);
      if (!SAFE.has(node.tagName.toLowerCase())) {
        node.replaceWith(...node.childNodes);
      } else {
        while (node.attributes.length) node.removeAttribute(node.attributes[0].name);
      }
    });
  };
  const div = document.createElement("div");
  div.innerHTML = text;
  walk(div);
  return div.innerHTML;
}

// Rich text editor with inline formatting toolbar.
// Uses contenteditable + execCommand. Parent MUST change key prop to reset content.
function RichTextInput({ value, onChange, placeholder, minRows, editorStyle }) {
  const ref = React.useRef();
  const [fmts, setFmts] = React.useState({});

  // Set content once on mount — key changes force remount to reset
  React.useEffect(() => {
    if (ref.current) ref.current.innerHTML = value || "";
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  function queryFmts() {
    setFmts({
      bold: document.queryCommandState("bold"),
      italic: document.queryCommandState("italic"),
      underline: document.queryCommandState("underline"),
      strikeThrough: document.queryCommandState("strikeThrough"),
      superscript: document.queryCommandState("superscript"),
      subscript: document.queryCommandState("subscript"),
    });
  }

  function applyFmt(cmd) {
    ref.current.focus();
    document.execCommand(cmd, false, null);
    queryFmts();
    onChange(ref.current.innerHTML);
  }

  const BTNS = [
    { cmd: "bold",          label: "B",  title: "Bold",          ls: { fontWeight: "700" } },
    { cmd: "italic",        label: "I",  title: "Italic",        ls: { fontStyle: "italic" } },
    { cmd: "underline",     label: "U",  title: "Underline",     ls: { textDecoration: "underline" } },
    { cmd: "strikeThrough", label: "S",  title: "Strikethrough", ls: { textDecoration: "line-through" } },
    null,
    { cmd: "superscript",   label: <span>x<sup>2</sup></span>, title: "Superscript", ls: { fontSize: "11px" } },
    { cmd: "subscript",     label: <span>x<sub>2</sub></span>, title: "Subscript",   ls: { fontSize: "11px" } },
  ];

  return (
    <div className="rich-wrap">
      <div className="rich-toolbar">
        {BTNS.map((b, i) =>
          b === null
            ? <span key={i} className="rich-sep" />
            : <button key={b.cmd} type="button"
                      className={"rich-btn" + (fmts[b.cmd] ? " on" : "")}
                      title={b.title}
                      onMouseDown={e => { e.preventDefault(); applyFmt(b.cmd); }}>
                <span style={b.ls}>{b.label}</span>
              </button>
        )}
      </div>
      <div
        ref={ref}
        className="rich-editor"
        contentEditable
        suppressContentEditableWarning
        style={{ minHeight: (minRows || 3) * 26 + "px", ...editorStyle }}
        data-placeholder={placeholder || ""}
        onInput={() => { queryFmts(); onChange(ref.current.innerHTML); }}
        onKeyUp={queryFmts}
        onMouseUp={queryFmts}
        onFocus={queryFmts}
        onPaste={e => {
          e.preventDefault();
          document.execCommand("insertText", false, e.clipboardData.getData("text/plain"));
        }}
      />
    </div>
  );
}

function bodyToBlocks(body) {
  if (!body || !body.trim()) return [];
  return [{ id: uidBlock(), type: "paragraph", text: body }];
}

function getBlocks(section) {
  if (Array.isArray(section.blocks)) return section.blocks;
  return bodyToBlocks(section.body || "");
}

// ---- Renderers (read-only) ----

function ParagraphBlock({ block }) {
  const text = block.text || "";
  const style = {};
  if (block.fontFamily) style.fontFamily = block.fontFamily;
  if (block.fontSize)   style.fontSize   = block.fontSize + "px";
  if (block.lineHeight) style.lineHeight  = block.lineHeight;
  if (/<[a-z]/i.test(text)) {
    return <div className="block-paragraph" style={style} dangerouslySetInnerHTML={{ __html: richHtml(text) }} />;
  }
  return (
    <div className="block-paragraph" style={style}>
      {text.split(/\n\n+/).map((p, i) => <p key={i}>{p}</p>)}
    </div>
  );
}

function HeadingBlock({ block }) {
  const Tag = block.level === 3 ? "h4" : "h3";
  const style = {};
  if (block.fontFamily) style.fontFamily = block.fontFamily;
  if (block.fontSize)   style.fontSize   = block.fontSize + "px";
  if (block.lineHeight) style.lineHeight  = block.lineHeight;
  return <Tag className={"block-heading lvl-" + (block.level || 2)} style={style}>{block.text}</Tag>;
}

function ImageBlock({ block }) {
  if (!block.dataUrl) return null;
  return (
    <figure className="block-image">
      <img src={block.dataUrl} alt={block.alt || ""} />
      {block.caption && <figcaption>{block.caption}</figcaption>}
    </figure>
  );
}

function TableBlock({ block }) {
  const rows = block.rows || [];
  if (rows.length === 0) return null;
  const headerRow = block.headerRow !== false;
  const [head, ...body] = headerRow ? [rows[0], ...rows.slice(1)] : [null, ...rows];
  return (
    <div className="block-table-wrap">
      <table className="block-table">
        {head && <thead><tr>{head.map((c, i) => <th key={i}>{c}</th>)}</tr></thead>}
        <tbody>
          {body.map((r, i) => (
            <tr key={i}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function GraphBlock({ block }) {
  const items = (block.items || []).filter(it => (it.label !== "" || it.value !== "") && !isNaN(Number(it.value)));
  if (items.length === 0) return null;
  const type = block.chartType || "bar-horizontal";
  const colors = ["#c66a3d", "#5d8a5d", "#3d6fb3", "#9b59b6", "#d4a017", "#2c3e50", "#117a65", "#c0392b"];

  let chart;
  if (type === "bar-horizontal") chart = <BarHorizontal items={items} unit={block.unit} colors={colors} />;
  else if (type === "bar-vertical") chart = <BarVertical items={items} unit={block.unit} colors={colors} />;
  else if (type === "line") chart = <LineChart items={items} unit={block.unit} colors={colors} />;
  else if (type === "pie" || type === "donut") chart = <PieChart items={items} unit={block.unit} colors={colors} donut={type === "donut"} />;
  else chart = <BarHorizontal items={items} unit={block.unit} colors={colors} />;

  return (
    <figure className="block-graph">
      {block.title && <div className="graph-title">{block.title}</div>}
      {chart}
    </figure>
  );
}

function BarHorizontal({ items, unit, colors }) {
  const max = Math.max(...items.map(it => Number(it.value) || 0), 0.0001);
  return (
    <div className="graph-bars">
      {items.map((it, i) => {
        const v = Number(it.value) || 0;
        const pct = Math.max(2, v / max * 100);
        return (
          <div key={i} className="graph-row">
            <div className="graph-label" title={it.label}>{it.label}</div>
            <div className="graph-track">
              <div className="graph-bar" style={{ width: pct + "%", background: colors[i % colors.length] }}>
                <span className="graph-value">{v}{unit ? " " + unit : ""}</span>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function BarVertical({ items, unit, colors }) {
  const max = Math.max(...items.map(it => Number(it.value) || 0), 0.0001);
  return (
    <div className="graph-vbars">
      {items.map((it, i) => {
        const v = Number(it.value) || 0;
        const h = Math.max(4, v / max * 100);
        return (
          <div key={i} className="vbar-col">
            <div className="vbar-value">{v}{unit ? " " + unit : ""}</div>
            <div className="vbar-track">
              <div className="vbar-fill" style={{ height: h + "%", background: colors[i % colors.length] }} />
            </div>
            <div className="vbar-label" title={it.label}>{it.label}</div>
          </div>
        );
      })}
    </div>
  );
}

function LineChart({ items, unit, colors }) {
  const W = 560, H = 240, P = 36;
  const max = Math.max(...items.map(it => Number(it.value) || 0));
  const min = Math.min(...items.map(it => Number(it.value) || 0), 0);
  const range = (max - min) || 1;
  const stepX = items.length > 1 ? (W - P * 2) / (items.length - 1) : 0;
  const pts = items.map((it, i) => {
    const v = Number(it.value) || 0;
    const x = P + i * stepX;
    const y = H - P - ((v - min) / range) * (H - P * 2);
    return [x, y, v, it.label];
  });
  const path = pts.map((p, i) => (i === 0 ? "M" : "L") + p[0] + "," + p[1]).join(" ");
  const area = path + ` L${pts[pts.length-1][0]},${H-P} L${pts[0][0]},${H-P} Z`;
  const color = colors[0];
  // gridlines
  const gridYs = [0, 0.25, 0.5, 0.75, 1].map(t => H - P - t * (H - P * 2));
  return (
    <svg className="graph-svg" viewBox={`0 0 ${W} ${H}`}>
      {gridYs.map((y, i) => (
        <line key={i} x1={P} x2={W-P} y1={y} y2={y} stroke="var(--rule)" strokeWidth="1" strokeDasharray={i === 4 ? "" : "2 4"} />
      ))}
      <path d={area} fill={color} opacity="0.12" />
      <path d={path} fill="none" stroke={color} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      {pts.map((p, i) => (
        <g key={i}>
          <circle cx={p[0]} cy={p[1]} r="4.5" fill="white" stroke={color} strokeWidth="2.5" />
          <text x={p[0]} y={H - P + 18} textAnchor="middle" className="svg-axis-label">{p[3]}</text>
          <text x={p[0]} y={p[1] - 10} textAnchor="middle" className="svg-value-label">{p[2]}{unit ? unit : ""}</text>
        </g>
      ))}
    </svg>
  );
}

function PieChart({ items, unit, colors, donut }) {
  const total = items.reduce((s, it) => s + (Number(it.value) || 0), 0);
  if (total <= 0) return <div style={{ color: "var(--ink-3)", fontStyle: "italic", fontSize: 14 }}>All values are zero.</div>;
  const S = 240;
  const cx = S / 2, cy = S / 2, r = S / 2 - 8;
  const ir = donut ? r * 0.58 : 0;
  let angle = -Math.PI / 2;
  const slices = items.map((it, i) => {
    const v = Number(it.value) || 0;
    const portion = v / total;
    const a1 = angle, a2 = angle + portion * Math.PI * 2;
    angle = a2;
    const large = portion > 0.5 ? 1 : 0;
    const x1 = cx + r * Math.cos(a1), y1 = cy + r * Math.sin(a1);
    const x2 = cx + r * Math.cos(a2), y2 = cy + r * Math.sin(a2);
    let d;
    if (donut) {
      const ix1 = cx + ir * Math.cos(a1), iy1 = cy + ir * Math.sin(a1);
      const ix2 = cx + ir * Math.cos(a2), iy2 = cy + ir * Math.sin(a2);
      d = `M${x1},${y1} A${r},${r} 0 ${large} 1 ${x2},${y2} L${ix2},${iy2} A${ir},${ir} 0 ${large} 0 ${ix1},${iy1} Z`;
    } else {
      d = `M${cx},${cy} L${x1},${y1} A${r},${r} 0 ${large} 1 ${x2},${y2} Z`;
    }
    return { d, color: colors[i % colors.length], label: it.label, value: v, pct: portion };
  });
  return (
    <div className="graph-pie-wrap">
      <svg className="graph-svg pie" viewBox={`0 0 ${S} ${S}`} style={{ width: S, maxWidth: "55%" }}>
        {slices.map((s, i) => (
          <path key={i} d={s.d} fill={s.color} stroke="var(--card)" strokeWidth="2" />
        ))}
        {donut && (
          <text x={cx} y={cy + 5} textAnchor="middle" className="svg-pie-center">{total}{unit ? unit : ""}</text>
        )}
      </svg>
      <div className="graph-legend">
        {slices.map((s, i) => (
          <div key={i} className="legend-row">
            <span className="legend-swatch" style={{ background: s.color }} />
            <span className="legend-label" title={s.label}>{s.label}</span>
            <span className="legend-value">{s.value}{unit ? unit : ""} <em>({Math.round(s.pct * 100)}%)</em></span>
          </div>
        ))}
      </div>
    </div>
  );
}

function BlockRenderer({ blocks }) {
  return (
    <div className="block-stack">
      {blocks.map(b => {
        switch (b.type) {
          case "paragraph": return <ParagraphBlock key={b.id} block={b} />;
          case "heading":   return <HeadingBlock key={b.id} block={b} />;
          case "image":     return <ImageBlock key={b.id} block={b} />;
          case "table":     return <TableBlock key={b.id} block={b} />;
          case "graph":     return <GraphBlock key={b.id} block={b} />;
          default: return null;
        }
      })}
    </div>
  );
}

// ---- Image upload helper: downsize to keep localStorage healthy ----
function resizeImageFile(file, maxDim = 1400) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement("canvas");
        canvas.width = width; canvas.height = height;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, width, height);
        try {
          const out = canvas.toDataURL("image/jpeg", 0.85);
          resolve(out);
        } catch (e) { reject(e); }
      };
      img.onerror = reject;
      img.src = reader.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

// ---- Font picker ----

const FONT_OPTIONS = [
  { value: "",                          label: "Default" },
  { value: "var(--sans)",               label: "Sans-serif" },
  { value: "var(--mono)",               label: "Monospace" },
  { value: "Georgia, serif",            label: "Georgia" },
  { value: "'Times New Roman', serif",  label: "Times New Roman" },
  { value: "Arial, sans-serif",         label: "Arial" },
];

function FontPicker({ value, onChange }) {
  const [open, setOpen] = React.useState(false);
  const ref = React.useRef();

  React.useEffect(() => {
    if (!open) return;
    function handle(e) {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    }
    document.addEventListener("mousedown", handle);
    return () => document.removeEventListener("mousedown", handle);
  }, [open]);

  const current = FONT_OPTIONS.find(o => o.value === value) || FONT_OPTIONS[0];

  return (
    <div className="font-picker" ref={ref}>
      <button
        type="button"
        className="font-picker-btn"
        onClick={() => setOpen(o => !o)}
      >
        {current.label}
        <span className="font-picker-arrow">▾</span>
      </button>
      {open && (
        <div className="font-picker-dropdown">
          {FONT_OPTIONS.map(opt => (
            <button
              key={opt.value || "__default__"}
              type="button"
              className={"font-picker-opt" + (opt.value === value ? " active" : "")}
              style={opt.value ? { fontFamily: opt.value } : undefined}
              onClick={() => { onChange(opt.value); setOpen(false); }}
            >
              {opt.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// ---- Block editors ----

function BlockEditorRow({ block, onChange, onMoveUp, onMoveDown, onDelete, onCancelDelete, pendingDelete, isFirst, isLast }) {
  return (
    <div className="block-edit-row">
      <div className="block-edit-head">
        <span className="block-edit-type">{block.type}</span>
        <div className="block-edit-actions">
          {pendingDelete ? (
            <>
              <span style={{ fontSize: 11, color: "var(--bad)", fontFamily: "var(--sans)", marginRight: 2 }}>Remove?</span>
              <button className="block-edit-iconbtn danger" style={{ background: "var(--bad)", color: "#fff", borderColor: "var(--bad)" }} onClick={onDelete} title="Confirm">Yes</button>
              <button className="block-edit-iconbtn" onClick={onCancelDelete} title="Cancel">No</button>
            </>
          ) : (
            <>
              <button className="block-edit-iconbtn" onClick={onMoveUp} disabled={isFirst} title="Move up">↑</button>
              <button className="block-edit-iconbtn" onClick={onMoveDown} disabled={isLast} title="Move down">↓</button>
              <button className="block-edit-iconbtn danger" onClick={onDelete} title="Delete block">✕</button>
            </>
          )}
        </div>
      </div>
      <div className="block-edit-body">
        {(block.type === "paragraph" || block.type === "heading") && (
          <div className="block-style-row">
            <span className="block-style-label">Font</span>
            <FontPicker value={block.fontFamily || ""} onChange={v => onChange({ fontFamily: v })} />
            <span className="block-style-label">Size (px)</span>
            <input
              className="block-style-input"
              style={{ width: 58 }}
              type="number"
              min="8" max="96" step="1"
              value={block.fontSize || ""}
              placeholder="19"
              onChange={e => onChange({ fontSize: e.target.value === "" ? "" : Number(e.target.value) })}
            />
            <span className="block-style-label">Spacing</span>
            <input
              className="block-style-input"
              style={{ width: 58 }}
              type="number"
              min="0.8" max="4" step="0.05"
              value={block.lineHeight || ""}
              placeholder="1.65"
              onChange={e => onChange({ lineHeight: e.target.value })}
            />
          </div>
        )}
        {block.type === "paragraph" && (
          <RichTextInput
            value={block.text || ""}
            onChange={text => onChange({ text })}
            placeholder="Paragraph text…"
            minRows={4}
            editorStyle={{
              fontFamily: block.fontFamily || undefined,
              fontSize: block.fontSize ? block.fontSize + "px" : undefined,
              lineHeight: block.lineHeight || undefined,
            }}
          />
        )}
        {block.type === "heading" && (
          <div className="heading-edit-wrap">
            <select className="heading-edit-level" value={block.level || 2} onChange={e => onChange({ level: Number(e.target.value) })}>
              <option value={2}>H2</option>
              <option value={3}>H3</option>
            </select>
            <input
              className="heading-edit-input"
              style={{
                fontSize: block.fontSize ? block.fontSize + "px" : (block.level === 3 ? "22px" : "28px"),
                lineHeight: block.lineHeight || (block.level === 3 ? 1.2 : 1.15),
                fontFamily: block.fontFamily || "var(--serif)",
              }}
              value={block.text || ""}
              onChange={e => onChange({ text: e.target.value })}
              placeholder="Heading text"
            />
          </div>
        )}
        {block.type === "image" && <ImageEditor block={block} onChange={onChange} />}
        {block.type === "table" && <TableEditor block={block} onChange={onChange} />}
        {block.type === "graph" && <GraphEditor block={block} onChange={onChange} />}
      </div>
    </div>
  );
}

function ImageEditor({ block, onChange }) {
  const inputRef = React.useRef();
  const [uploading, setUploading] = React.useState(false);
  async function handleFile(file) {
    if (!file) return;
    setUploading(true);
    try {
      const dataUrl = await resizeImageFile(file);
      onChange({ dataUrl });
    } catch (e) {
      showToast("Could not load image.", "error");
    }
    setUploading(false);
  }
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      {block.dataUrl ? (
        <div className="image-preview">
          <img src={block.dataUrl} alt={block.alt || ""} />
        </div>
      ) : (
        <div className="image-drop" onClick={() => inputRef.current?.click()}>
          <div style={{ fontSize: 28, color: "var(--ink-3)" }}>🖼</div>
          <div style={{ fontSize: 13, color: "var(--ink-3)" }}>
            {uploading ? "Loading…" : "Click to upload an image"}
          </div>
        </div>
      )}
      <input ref={inputRef} type="file" accept="image/*" style={{ display: "none" }}
             onChange={e => handleFile(e.target.files?.[0])} />
      <div style={{ display: "flex", gap: 8 }}>
        <button className="btn ghost small" onClick={() => inputRef.current?.click()}>
          {block.dataUrl ? "Replace image" : "Upload image"}
        </button>
        {block.dataUrl && (
          <button className="btn ghost small" onClick={() => onChange({ dataUrl: "" })}>Remove image</button>
        )}
      </div>
      <input value={block.caption || ""} onChange={e => onChange({ caption: e.target.value })} placeholder="Caption (optional)" />
      <input value={block.alt || ""} onChange={e => onChange({ alt: e.target.value })} placeholder="Alt text (optional)" />
    </div>
  );
}

function TableEditor({ block, onChange }) {
  const rows = block.rows && block.rows.length ? block.rows : [["", ""], ["", ""]];
  const headerRow = block.headerRow !== false;

  function update(r, c, v) {
    const next = rows.map(row => [...row]);
    next[r][c] = v;
    onChange({ rows: next });
  }
  function addRow() {
    const cols = rows[0]?.length || 2;
    onChange({ rows: [...rows, Array(cols).fill("")] });
  }
  function addCol() {
    onChange({ rows: rows.map(r => [...r, ""]) });
  }
  function delRow(i) {
    if (rows.length <= 1) return;
    onChange({ rows: rows.filter((_, idx) => idx !== i) });
  }
  function delCol(i) {
    if ((rows[0]?.length || 0) <= 1) return;
    onChange({ rows: rows.map(r => r.filter((_, idx) => idx !== i)) });
  }

  return (
    <div className="table-editor">
      <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, color: "var(--ink-2)" }}>
        <input type="checkbox" checked={headerRow} onChange={e => onChange({ headerRow: e.target.checked })} />
        First row is header
      </label>
      <div className="table-edit-wrap">
        <table className="table-edit">
          <tbody>
            {rows.map((row, ri) => (
              <tr key={ri} className={ri === 0 && headerRow ? "is-header" : ""}>
                {row.map((cell, ci) => (
                  <td key={ci}>
                    <input value={cell} onChange={e => update(ri, ci, e.target.value)} placeholder={ri === 0 && headerRow ? `Col ${ci + 1}` : "—"} />
                  </td>
                ))}
                <td className="row-action">
                  <button className="block-edit-iconbtn danger" onClick={() => delRow(ri)} title="Delete row">−</button>
                </td>
              </tr>
            ))}
            <tr>
              {rows[0].map((_, ci) => (
                <td key={ci} className="col-action">
                  <button className="block-edit-iconbtn danger" onClick={() => delCol(ci)} title="Delete column">−</button>
                </td>
              ))}
              <td />
            </tr>
          </tbody>
        </table>
      </div>
      <div style={{ display: "flex", gap: 8 }}>
        <button className="btn ghost small" onClick={addRow}>+ Row</button>
        <button className="btn ghost small" onClick={addCol}>+ Column</button>
      </div>
    </div>
  );
}

function GraphEditor({ block, onChange }) {
  const items = block.items && block.items.length ? block.items : [{ label: "", value: "" }, { label: "", value: "" }];
  const chartType = block.chartType || "bar-horizontal";
  function update(i, patch) {
    const next = items.map((it, idx) => idx === i ? { ...it, ...patch } : it);
    onChange({ items: next });
  }
  function add() { onChange({ items: [...items, { label: "", value: "" }] }); }
  function remove(i) { onChange({ items: items.filter((_, idx) => idx !== i) }); }

  const TYPES = [
    { id: "bar-horizontal", label: "Bar (horizontal)", icon: "▬" },
    { id: "bar-vertical",   label: "Bar (vertical)",   icon: "▮" },
    { id: "line",           label: "Line",             icon: "📈" },
    { id: "pie",            label: "Pie",              icon: "◔" },
    { id: "donut",          label: "Donut",            icon: "◎" },
  ];

  return (
    <div className="graph-editor">
      <div className="chart-type-row">
        {TYPES.map(t => (
          <button key={t.id}
                  className={"chart-type-btn" + (chartType === t.id ? " active" : "")}
                  onClick={() => onChange({ chartType: t.id })}>
            <span className="chart-type-icon">{t.icon}</span>
            <span>{t.label}</span>
          </button>
        ))}
      </div>
      <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
        <input value={block.title || ""} onChange={e => onChange({ title: e.target.value })} placeholder="Chart title (optional)" style={{ flex: 2 }} />
        <input value={block.unit || ""} onChange={e => onChange({ unit: e.target.value })} placeholder="Unit (e.g. %)" style={{ flex: 1 }} />
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 8 }}>
        {items.map((it, i) => (
          <div key={i} style={{ display: "flex", gap: 8 }}>
            <input value={it.label} onChange={e => update(i, { label: e.target.value })} placeholder="Label" style={{ flex: 2 }} />
            <input value={it.value} onChange={e => update(i, { value: e.target.value })} placeholder="Value" type="number" style={{ flex: 1 }} />
            <button className="block-edit-iconbtn danger" onClick={() => remove(i)} title="Remove">✕</button>
          </div>
        ))}
        <button className="btn ghost small" style={{ alignSelf: "flex-start", marginTop: 4 }} onClick={add}>+ Add row</button>
      </div>
      {items.some(it => Number(it.value) > 0) && (
        <div style={{ marginTop: 12, padding: 12, background: "var(--paper)", borderRadius: 6, border: "1px dashed var(--rule)" }}>
          <div style={{ fontSize: 11, fontFamily: "var(--mono)", color: "var(--ink-3)", letterSpacing: "0.08em", textTransform: "uppercase", marginBottom: 6 }}>Preview</div>
          <GraphBlock block={{ ...block, items, chartType }} />
        </div>
      )}
    </div>
  );
}

function BlockEditor({ blocks, onChange }) {
  const [pendingDeleteId, setPendingDeleteId] = React.useState(null);
  function patchBlock(i, patch) {
    const next = blocks.map((b, idx) => idx === i ? { ...b, ...patch } : b);
    onChange(next);
  }
  function move(i, dir) {
    const j = i + dir;
    if (j < 0 || j >= blocks.length) return;
    const next = [...blocks];
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
  }
  function del(id) {
    if (pendingDeleteId === id) {
      setPendingDeleteId(null);
      onChange(blocks.filter(b => b.id !== id));
    } else {
      setPendingDeleteId(id);
    }
  }
  function add(type) {
    const newBlock = { id: uidBlock(), type };
    if (type === "paragraph") newBlock.text = "";
    if (type === "heading") { newBlock.text = ""; newBlock.level = 2; }
    if (type === "image") { newBlock.dataUrl = ""; newBlock.caption = ""; newBlock.alt = ""; }
    if (type === "table") { newBlock.rows = [["Header A", "Header B"], ["", ""], ["", ""]]; newBlock.headerRow = true; }
    if (type === "graph") { newBlock.title = ""; newBlock.unit = ""; newBlock.chartType = "bar-horizontal"; newBlock.items = [{ label: "", value: "" }, { label: "", value: "" }]; }
    onChange([...blocks, newBlock]);
  }
  return (
    <div className="block-editor">
      {blocks.length === 0 && (
        <div style={{ padding: "20px 0", textAlign: "center", color: "var(--ink-3)", fontFamily: "var(--serif)", fontStyle: "italic" }}>
          Empty section. Add your first block below.
        </div>
      )}
      {blocks.map((b, i) => (
        <BlockEditorRow
          key={b.id}
          block={b}
          isFirst={i === 0}
          isLast={i === blocks.length - 1}
          pendingDelete={pendingDeleteId === b.id}
          onChange={(patch) => patchBlock(i, patch)}
          onMoveUp={() => move(i, -1)}
          onMoveDown={() => move(i, 1)}
          onDelete={() => del(b.id)}
          onCancelDelete={() => setPendingDeleteId(null)}
        />
      ))}
      <div className="block-add-bar">
        <span style={{ fontFamily: "var(--mono)", fontSize: 11, color: "var(--ink-3)", textTransform: "uppercase", letterSpacing: "0.08em", marginRight: 4 }}>Add block:</span>
        <button className="btn ghost small" onClick={() => add("paragraph")}>¶ Text</button>
        <button className="btn ghost small" onClick={() => add("heading")}>H Heading</button>
        <button className="btn ghost small" onClick={() => add("image")}>🖼 Image</button>
        <button className="btn ghost small" onClick={() => add("table")}>▦ Table</button>
        <button className="btn ghost small" onClick={() => add("graph")}>▮ Graph</button>
      </div>
    </div>
  );
}

Object.assign(window, { BlockRenderer, BlockEditor, RichTextInput, richHtml, getBlocks, bodyToBlocks, uidBlock });
