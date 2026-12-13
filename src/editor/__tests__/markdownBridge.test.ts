import { describe, expect, it } from 'vitest';
import {
  markdownBodyToTiptapHtml,
  splitFrontmatter,
  tiptapJsonToMarkdown,
} from '@/editor/markdownBridge';

describe('markdownBridge', () => {
  it('splits YAML frontmatter without altering it', () => {
    const raw = '---\ntitle: Test\ntags: [a, b]\n---\n\n# Titre\n\nContenu\n';
    const split = splitFrontmatter(raw);
    expect(split.frontmatter).toBe('---\ntitle: Test\ntags: [a, b]\n---\n');
    expect(split.body).toBe('\n# Titre\n\nContenu\n');
  });

  it('converts GFM task lists and local image paths into Tiptap HTML', () => {
    const html = markdownBodyToTiptapHtml(
      '- [ ] Acheter du café\n- [x] Déployer\n\n![capture](assets/pic.png)\n',
      (rel) => `asset://localhost/vault/${rel}`
    );

    expect(html).toContain('<ul data-type="taskList">');
    expect(html).toContain('<li data-type="taskItem" data-checked="false"><p>Acheter du café</p></li>');
    expect(html).toContain('<li data-type="taskItem" data-checked="true"><p>Déployer</p></li>');
    expect(html).toContain('src="asset://localhost/vault/assets/pic.png"');
    expect(html).toContain('data-rel-src="assets/pic.png"');
  });

  it('strips unsafe scripts, inline event handlers and javascript URIs', () => {
    const html = markdownBodyToTiptapHtml(
      'Hello <script>alert(1)</script><img src="x" onerror="alert(2)"> [bad](javascript:alert(3))',
      (rel) => rel
    );
    expect(html).not.toContain('<script');
    expect(html).not.toContain('onerror=');
    expect(html.toLowerCase()).not.toContain('javascript:');
  });

  it('serializes Tiptap JSON back to clean Markdown preserving frontmatter and relSrc', () => {
    const md = tiptapJsonToMarkdown(
      {
        type: 'doc',
        content: [
          { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'Idées' }] },
          {
            type: 'paragraph',
            content: [
              { type: 'text', text: 'Un mot ' },
              { type: 'text', text: 'important', marks: [{ type: 'bold' }] },
              { type: 'text', text: ' et un ' },
              {
                type: 'text',
                text: 'lien',
                marks: [{ type: 'link', attrs: { href: 'https://example.com' } }],
              },
            ],
          },
          {
            type: 'taskList',
            content: [
              {
                type: 'taskItem',
                attrs: { checked: false },
                content: [{ type: 'paragraph', content: [{ type: 'text', text: 'À faire' }] }],
              },
              {
                type: 'taskItem',
                attrs: { checked: true },
                content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Fait' }] }],
              },
            ],
          },
          {
            type: 'image',
            attrs: {
              src: 'asset://localhost/vault/assets/pic.png',
              relSrc: 'assets/pic.png',
              alt: 'capture',
            },
          },
        ],
      },
      '---\ntitle: Test\n---\n'
    );

    expect(md).toBe(
      '---\ntitle: Test\n---\n\n# Idées\n\nUn mot **important** et un [lien](https://example.com)\n\n- [ ] À faire\n- [x] Fait\n\n![capture](assets/pic.png)\n'
    );
  });
});
