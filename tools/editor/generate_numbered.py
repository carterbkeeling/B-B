#!/usr/bin/env python3
"""
Rebuilt numbered-reference generator for the B+B Site Editor tool.

Scans the real site's index.html, assigns a sequential data-num to every
user-referenceable element (text, image, link, doodle, decoration, widget,
page, popup) in document order, and emits:
  - site-embed.html   (real site HTML + data-num/data-ekey attrs + the
                        editor-bridge overlay script, recovered verbatim
                        from the previously-published artifact)
  - legend.json        (flat [{num, category, label, value}, ...])
  - toolbar-data.js    (window.TOOLBAR_DATA = {colors, patterns, legend})

Run from this directory. Reads directly from /home/user/B-B/{index.html,
styles.css, script.js}; copies those + images/audio into ./ as needed by
a separate sync step (see sync.sh), this script only regenerates the three
files above from whatever is currently in ./index.html's SOURCE copy —
no: it reads the REAL site directly, per SRC below.
"""
import html
import json
import re
from html.parser import HTMLParser
from pathlib import Path

SRC = "/home/user/B-B/index.html"
HERE = Path(__file__).parent

PAGE_TITLES = {
    'home': "Countdown (Home)",
    'history-of-us': "B+B History",
    'betty-history': "Betty's B+B History",
    'itinerary': "Itinerary",
    'date-ideas': "Date Ideas",
    'prep-guide': "Prep Guide",
    'todo': "Carter's To-Do",
    'vegas-history': "History of Vegas",
    'secret': "Secret Jackpot page",
    'diner': "The Diner",
}
POPUP_IDS = {
    'doodleHeartMsg': "Popup: corner-heart secret message",
    'fakeErrorBox': "Popup: fake system error box",
    'footerSecret': "Popup: footer secret ('est. the day...')",
    'mascotBubble': "Popup: mascot speech bubble",
}
WIDGET_CLASS_LABELS = [
    ('blinkie-strip', "Blinkie badge strip (container)"),
    ('webring-widget', "Webring"),
    ('hit-counter-widget', "Visitor Counter"),
    ('cursor-widget', "Cursor Customizer & Trail"),
]
TEXT_TAGS = {'h2', 'h3', 'h4', 'p', 'span', 'button', 'td', 'li', 'figcaption'}
VOID_TAGS = {'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input',
             'link', 'meta', 'param', 'source', 'track', 'wbr'}


def classes(attrs):
    c = attrs.get('class', '') or ''
    return set(c.split())


class Node:
    __slots__ = ('tag', 'attrs', 'start', 'end', 'children', 'parent')

    def __init__(self, tag, attrs, start, parent):
        self.tag = tag
        self.attrs = attrs
        self.start = start  # offset of the '<' of the start tag
        self.end = None      # offset right after the matching '>' of end tag
        self.children = []   # list of Node or str (text)
        self.parent = parent


class TreeBuilder(HTMLParser):
    def __init__(self, raw):
        super().__init__(convert_charrefs=False)
        self.raw = raw
        self.root = Node('#root', {}, 0, None)
        self.stack = [self.root]
        # map line number (1-based) -> char offset of start of that line
        self.line_offsets = [0]
        for line in raw.splitlines(keepends=True):
            self.line_offsets.append(self.line_offsets[-1] + len(line))

    def _offset(self):
        line, col = self.getpos()
        return self.line_offsets[line - 1] + col

    def handle_starttag(self, tag, attrs_list):
        attrs = dict(attrs_list)
        start = self._offset()
        node = Node(tag, attrs, start, self.stack[-1])
        self.stack[-1].children.append(node)
        if tag in VOID_TAGS:
            node.end = start  # no real end; not used for void tags
        else:
            self.stack.append(node)

    def handle_startendtag(self, tag, attrs_list):
        # self-closed e.g. <br/>
        self.handle_starttag(tag, attrs_list)
        if tag not in VOID_TAGS and self.stack[-1].tag == tag:
            self.stack.pop()

    def handle_endtag(self, tag):
        # pop until we find a matching open tag (tolerant of stray/unclosed tags)
        for i in range(len(self.stack) - 1, 0, -1):
            if self.stack[i].tag == tag:
                node = self.stack[i]
                node.end = self._offset() + len(self.raw[self._offset():].split('>', 1)[0]) + 1
                del self.stack[i:]
                return
        # no match found; ignore stray end tag

    def handle_data(self, data):
        self.stack[-1].children.append(data)

    def handle_entityref(self, name):
        self.stack[-1].children.append(html.unescape('&' + name + ';'))

    def handle_charref(self, name):
        self.stack[-1].children.append(html.unescape('&#' + name + ';'))


def node_text(node):
    """Concatenate all descendant text, ignoring nested element markup.
    A <br> becomes a space so flattened lines don't run together."""
    parts = []
    def walk(n):
        for c in n.children:
            if isinstance(c, str):
                parts.append(c)
            elif c.tag == 'br':
                parts.append(' ')
            else:
                walk(c)
    walk(node)
    text = ''.join(parts)
    text = re.sub(r'[ \t]+', ' ', text)
    return text.strip()


def truncate(s, n=70):
    s = s.replace('\n', ' ')
    return s if len(s) <= n else s[:n]


class Scanner:
    def __init__(self):
        self.entries = []          # list of dicts: num, category, label, value
        self.injections = []       # list of (offset, attr_string)
        self.num = 0
        self.ekey_counters = {'t': 0, 'i': 0, 'h': 0, 'd': 0}
        self.ekey_manifest = {'text': {}, 'images': {}, 'hrefs': {}, 'doodles': {}}

    def next_num(self):
        self.num += 1
        return self.num

    def next_ekey(self, kind):
        self.ekey_counters[kind] += 1
        return kind + str(self.ekey_counters[kind])

    def inject(self, node, attr_string):
        # insert right before the '>' that closes the start tag
        raw_from = node.start
        self.injections.append((raw_from, attr_string))

    def add_entry(self, category, label, value, node=None, ekey=None, extra_attrs=''):
        n = self.next_num()
        self.entries.append({'num': n, 'category': category, 'label': label, 'value': value})
        if node is not None:
            attr = ' data-num="%d"' % n
            if ekey:
                attr += ekey
            attr += extra_attrs
            self.inject(node, attr)
        return n

    def walk(self, node, ctx):
        """ctx carries flags: in_ticker_track, ticker_seen, in_blinkie,
        in_checkbox_label, suppress (inside a popup/already-atomic subtree)"""
        tag = node.tag
        attrs = node.attrs
        cls = classes(attrs)

        # ---- Popups: one entry, suppress descendants ----
        if attrs.get('id') in POPUP_IDS:
            self.add_entry('popup', POPUP_IDS[attrs['id']], None, node)
            return  # do not recurse

        # ---- Pages ----
        if tag == 'section' and 'page' in cls:
            pid = attrs.get('id', '')
            title = PAGE_TITLES.get(pid, pid.replace('-', ' ').title())
            self.add_entry('page', 'Page: ' + title, pid, node)

        # ---- Ransom-note banner (text-group) ----
        if 'ransom-note' in cls:
            value = node_text(node)
            self.add_entry('text-group', 'Ransom-note banner', value, node)
            return  # suppress per-letter spans inside

        # ---- Ticker container (widget) ----
        if tag == 'div' and 'ticker' in cls and 'ticker-track' not in cls and 'ticker-content' not in cls:
            page_ctx = ctx.get('page_title', 'Home')
            self.add_entry('widget', 'Marquee ticker (%s)' % page_ctx, ' '.join(sorted(cls)), node)

        # ---- Ticker content pair (merge duplicates) ----
        if tag == 'span' and 'ticker-content' in cls:
            if ctx.get('track_state', {}).get('seen'):
                return  # skip the aria-hidden duplicate entirely
            value = node_text(node)
            ekey = self.next_ekey('t')
            self.ekey_manifest['text'][ekey] = {'value': value, 'kind': 'ticker-pair'}
            self.add_entry('text', 'Text (ticker-pair)', value, node, ekey=' data-ekey="%s"' % ekey)
            track_state = ctx.get('track_state')
            if track_state is not None:
                track_state['seen'] = True  # mutate shared dict so the sibling duplicate is skipped
            return

        # ---- Known decoration containers ----
        deco_label = None
        if 'tape-left' in cls:
            deco_label = 'Header tape strip (left)'
        elif 'tape-right' in cls:
            deco_label = 'Header tape strip (right)'
        elif 'washi-tape' in cls:
            deco_label = 'Washi tape strip (blue/green stripes)'
        if deco_label:
            self.add_entry('decoration', deco_label, ' '.join(sorted(cls)), node)

        is_blinkie = tag == 'div' and 'blinkie' in cls and 'blinkie-strip' not in cls
        if is_blinkie:
            m = re.search(r'blinkie-(\S+)', ' '.join(sorted(cls)))
            variant = m.group(1) if m else '?'
            self.add_entry('decoration', 'Blinkie badge (background/border): %s' % variant,
                            ' '.join(sorted(cls)), node)

        # ---- Known widget containers (by class) ----
        for key, label in WIDGET_CLASS_LABELS:
            if key in cls:
                self.add_entry('widget', label, key, node)
                break

        # ---- Mascot (interactive) ----
        elem_id = attrs.get('id', '').lower()
        if tag in ('div', 'button') and 'mascot' in elem_id and 'bubble' not in elem_id:
            self.add_entry('interactive', 'Mascot (idle pixel critter, click target)', 'mascot', node)

        # ---- Doodles: standalone inline SVG (exclude 0x0 filter defs) ----
        if tag == 'svg':
            if attrs.get('width') == '0' or attrs.get('height') == '0':
                return  # hidden filter def, not a doodle
            svg_html = render_svg(node)
            ekey = self.next_ekey('d')
            self.ekey_manifest['doodles'][ekey] = {
                'value': svg_html, 'width': attrs.get('width', ''), 'height': attrs.get('height', '')
            }
            self.add_entry('doodle', 'Hand-drawn doodle (SVG)', truncate(svg_html), node,
                            extra_attrs=' data-doodle-ekey="%s"' % ekey)
            return  # don't walk into svg internals as separate elements

        # ---- Links ----
        if tag == 'a' and attrs.get('href'):
            href = attrs['href']
            ekey = self.next_ekey('h')
            self.ekey_manifest['hrefs'][ekey] = {'value': href, 'kind': 'a-href'}
            self.add_entry('link', 'Link href', href, node, extra_attrs=' data-href-ekey="%s"' % ekey)
            # fall through: still walk children (may contain an <img> or text)

        # ---- Images ----
        if tag == 'img' and attrs.get('src'):
            ekey = self.next_ekey('i')
            self.ekey_manifest['images'][ekey] = {'value': attrs['src'], 'kind': 'img'}
            self.add_entry('image', 'Photo', attrs['src'], node, ekey=' data-ekey="%s"' % ekey)
            return

        # ---- Checkbox-label text: <label><input type=checkbox> TEXT</label> ----
        if tag == 'label':
            has_checkbox = any(isinstance(c, Node) and c.tag == 'input' and
                                c.attrs.get('type') == 'checkbox' for c in node.children)
            if has_checkbox:
                value = node_text(node)
                ekey = self.next_ekey('t')
                self.ekey_manifest['text'][ekey] = {'value': value, 'kind': 'checkbox-label'}
                self.add_entry('text', 'Text (checkbox-label)', value, node, ekey=' data-ekey="%s"' % ekey)
                return  # don't also number the input or re-walk text

        # ---- Generic text container ----
        if tag in TEXT_TAGS:
            # does this element have any element-children that need their own
            # numbering (img, svg, a[href], nested block)? If so we still
            # recurse normally instead of treating it as atomic text, EXCEPT
            # simple inline formatting (strong/em/b/i) which we flatten.
            has_structural_child = any(
                isinstance(c, Node) and c.tag not in ('strong', 'em', 'b', 'i', 'br')
                for c in node.children
            )
            if not has_structural_child:
                value = node_text(node)
                if value:
                    ekey = self.next_ekey('t')
                    self.ekey_manifest['text'][ekey] = {'value': value, 'kind': 'tag:' + tag}
                    self.add_entry('text', 'Text (tag:%s)' % tag, value, node,
                                    ekey=' data-ekey="%s"' % ekey)
                return  # atomic: don't recurse further
            # else: fall through and recurse normally so nested <a>/<img> etc
            # still get their own entries; the plain text directly in this
            # element (outside the structural children) is skipped (rare).

        # ---- Track page title context for ticker labels ----
        if tag == 'section' and 'page' in cls:
            ctx = dict(ctx)
            ctx['page_title'] = PAGE_TITLES.get(attrs.get('id', ''), attrs.get('id', ''))

        if tag == 'div' and 'ticker-track' in cls:
            ctx = dict(ctx)
            ctx['track_state'] = {'seen': False}

        # ---- Recurse ----
        for child in node.children:
            if isinstance(child, Node):
                self.walk(child, ctx)


def render_svg(node):
    """Best-effort reconstruction of an svg node's outerHTML from attrs/children."""
    def attrs_str(attrs):
        return ''.join(' %s="%s"' % (k, v) for k, v in attrs.items())
    def render(n):
        if isinstance(n, str):
            return n
        inner = ''.join(render(c) for c in n.children)
        return '<%s%s>%s</%s>' % (n.tag, attrs_str(n.attrs), inner, n.tag)
    return render(node)


def apply_injections(raw, injections):
    # insert in reverse offset order so earlier offsets stay valid
    injections = sorted(injections, key=lambda x: x[0], reverse=True)
    out = raw
    for offset, attr in injections:
        # find the end of the tag name starting at offset (skip '<tagname')
        m = re.match(r'<([a-zA-Z0-9]+)', out[offset:offset + 40])
        if not m:
            continue
        tag_end = offset + 1 + len(m.group(1))
        out = out[:tag_end] + attr + out[tag_end:]
    return out


def main():
    raw = Path(SRC).read_text(encoding='utf-8')
    builder = TreeBuilder(raw)
    builder.feed(raw)

    scanner = Scanner()
    scanner.walk(builder.root, {'ticker_seen': False, 'page_title': 'Home'})

    patched = apply_injections(raw, scanner.injections)

    # --- counts for sanity check ---
    cat_counts = {}
    for e in scanner.entries:
        cat_counts[e['category']] = cat_counts.get(e['category'], 0) + 1
    print("category counts:", json.dumps(cat_counts, indent=2))
    print("TOTAL NUMBERED:", len(scanner.entries))

    # --- write legend.json ---
    (HERE / 'legend.json').write_text(json.dumps(scanner.entries, ensure_ascii=False, indent=None))

    # --- write toolbar-data.js ---
    colors = {
        'hotpink': '#ff2d55', 'orange': '#ff8c00', 'yellow': '#ffd23f', 'acid': '#d4ff3a',
        'cyan': '#3ddcff', 'purple': '#9c5cff', 'ink': '#16121f', 'paper': '#f6f1e4', 'paper-dark': '#e9e1cc',
    }
    patterns = {
        'history-of-us': {'preset': 'pattern-graph'},
        'betty-history': {'preset': 'pattern-cloud'},
        'rankings': {'preset': 'pattern-spotlight'},
        'memories': {'preset': 'pattern-sunset'},
        'photo-album': {'preset': 'pattern-kraft'},
        'shanghai': {'preset': 'pattern-passport'},
        'itinerary': {'preset': 'pattern-dots'},
        'date-ideas': {'preset': 'pattern-hearts'},
        'prep-guide': {'preset': 'pattern-check'},
        'todo': {'preset': 'pattern-paper'},
        'vegas-history': {'preset': 'pattern-stars'},
    }
    toolbar_data = {'colors': colors, 'patterns': patterns, 'legend': scanner.entries}
    (HERE / 'toolbar-data.js').write_text(
        'window.TOOLBAR_DATA = ' + json.dumps(toolbar_data, ensure_ascii=False) + ';\n'
    )

    # --- build site-embed.html: patched real HTML + ekey-manifest + editor-bridge ---
    manifest = {
        'text': scanner.ekey_manifest['text'],
        'images': scanner.ekey_manifest['images'],
        'hrefs': scanner.ekey_manifest['hrefs'],
        'doodles': scanner.ekey_manifest['doodles'],
        'colors': colors,
        'patterns': patterns,
    }
    manifest_json = json.dumps(manifest, ensure_ascii=False)

    bridge_script = (HERE / 'editor-bridge.snippet.html').read_text(encoding='utf-8')

    # insert manifest + bridge right before </body>
    injected = (
        '<script type="application/json" id="ekey-manifest">%s</script>\n' % manifest_json
        + bridge_script
    )
    if '</body>' in patched:
        patched = patched.replace('</body>', injected + '</body>', 1)
    else:
        patched += injected

    (HERE / 'site-embed.html').write_text(patched, encoding='utf-8')
    print("Wrote site-embed.html, legend.json, toolbar-data.js")


if __name__ == '__main__':
    main()
