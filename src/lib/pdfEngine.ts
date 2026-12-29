import { jsPDF } from 'jspdf';
import type {
  Achievement,
  Certificate,
  PortfolioPayload,
  PortfolioTemplate,
  Project,
  ResumePayload,
  ResumeTemplate,
} from '../types/proflio.ts';
import { isSafeUrl } from './fileUtils.ts';

/**
 * Normalizes smart quotes, dashes, and unsupported characters for standard PDF fonts
 * so searchable/selectable text always renders cleanly without garbled glyphs.
 */
function pdfText(input: string | null | undefined): string {
  if (!input) return '';
  return String(input)
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/\u00A0/g, ' ')
    .replace(/\u2022/g, '-')
    .replace(/[^\x09\x0A\x0D\x20-\x7E\xA1-\xFF]/g, '');
}

async function fetchImageAsDataUrl(url: string): Promise<{ dataUrl: string; format: 'PNG' | 'JPEG'; width: number; height: number } | null> {
  try {
    const res = await fetch(url, { credentials: 'include' });
    if (!res.ok) return null;
    const blob = await res.blob();
    if (!blob.type.startsWith('image/')) return null;

    // Convert WebP/PNG/JPEG via canvas to crisp PNG/JPEG for jsPDF compatibility
    const objectUrl = URL.createObjectURL(blob);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = reject;
        el.src = objectUrl;
      });
      const maxDim = 1200;
      let targetW = img.naturalWidth || 800;
      let targetH = img.naturalHeight || 600;
      if (targetW > maxDim || targetH > maxDim) {
        const ratio = Math.min(maxDim / targetW, maxDim / targetH);
        targetW = Math.round(targetW * ratio);
        targetH = Math.round(targetH * ratio);
      }
      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, targetW, targetH);
      ctx.drawImage(img, 0, 0, targetW, targetH);
      const isPng = blob.type === 'image/png';
      return {
        dataUrl: canvas.toDataURL(isPng ? 'image/png' : 'image/jpeg', 0.9),
        format: isPng ? 'PNG' : 'JPEG',
        width: targetW,
        height: targetH,
      };
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  } catch {
    return null;
  }
}

interface TemplatePalette {
  primary: [number, number, number];
  accent: [number, number, number];
  body: [number, number, number];
  muted: [number, number, number];
  rule: [number, number, number];
  bannerBg: [number, number, number] | null;
  bannerText: [number, number, number];
  font: 'helvetica' | 'times' | 'courier';
  headingStyle: 'clean' | 'classic' | 'banner' | 'sidebar-rule';
}

const PORTFOLIO_PALETTES: Record<PortfolioTemplate, TemplatePalette> = {
  'Modern Minimal': {
    primary: [16, 27, 61],
    accent: [20, 184, 166],
    body: [23, 32, 51],
    muted: [100, 116, 139],
    rule: [226, 232, 240],
    bannerBg: null,
    bannerText: [16, 27, 61],
    font: 'helvetica',
    headingStyle: 'clean',
  },
  'Professional Classic': {
    primary: [16, 27, 61],
    accent: [23, 37, 84],
    body: [23, 32, 51],
    muted: [71, 85, 105],
    rule: [203, 213, 225],
    bannerBg: null,
    bannerText: [16, 27, 61],
    font: 'times',
    headingStyle: 'classic',
  },
  'Creative Portfolio': {
    primary: [16, 27, 61],
    accent: [13, 148, 136],
    body: [23, 32, 51],
    muted: [100, 116, 139],
    rule: [204, 251, 241],
    bannerBg: [16, 27, 61],
    bannerText: [255, 255, 255],
    font: 'helvetica',
    headingStyle: 'banner',
  },
  'Student Portfolio': {
    primary: [23, 37, 84],
    accent: [20, 184, 166],
    body: [23, 32, 51],
    muted: [100, 116, 139],
    rule: [226, 232, 240],
    bannerBg: [241, 245, 249],
    bannerText: [16, 27, 61],
    font: 'helvetica',
    headingStyle: 'banner',
  },
  'Developer Portfolio': {
    primary: [16, 27, 61],
    accent: [13, 148, 136],
    body: [23, 32, 51],
    muted: [71, 85, 105],
    rule: [203, 213, 225],
    bannerBg: [16, 27, 61],
    bannerText: [255, 255, 255],
    font: 'helvetica',
    headingStyle: 'banner',
  },
  'Project Showcase': {
    primary: [16, 27, 61],
    accent: [20, 184, 166],
    body: [23, 32, 51],
    muted: [100, 116, 139],
    rule: [226, 232, 240],
    bannerBg: null,
    bannerText: [16, 27, 61],
    font: 'helvetica',
    headingStyle: 'sidebar-rule',
  },
};

const RESUME_PALETTES: Record<ResumeTemplate, TemplatePalette> = {
  'Modern Professional': {
    primary: [16, 27, 61],
    accent: [20, 184, 166],
    body: [23, 32, 51],
    muted: [100, 116, 139],
    rule: [226, 232, 240],
    bannerBg: null,
    bannerText: [16, 27, 61],
    font: 'helvetica',
    headingStyle: 'clean',
  },
  'Minimal Classic': {
    primary: [23, 32, 51],
    accent: [71, 85, 105],
    body: [23, 32, 51],
    muted: [100, 116, 139],
    rule: [203, 213, 225],
    bannerBg: null,
    bannerText: [23, 32, 51],
    font: 'times',
    headingStyle: 'classic',
  },
  'Student Resume': {
    primary: [23, 37, 84],
    accent: [13, 148, 136],
    body: [23, 32, 51],
    muted: [100, 116, 139],
    rule: [226, 232, 240],
    bannerBg: null,
    bannerText: [16, 27, 61],
    font: 'helvetica',
    headingStyle: 'clean',
  },
  'Developer Resume': {
    primary: [16, 27, 61],
    accent: [13, 148, 136],
    body: [23, 32, 51],
    muted: [71, 85, 105],
    rule: [203, 213, 225],
    bannerBg: [248, 250, 252],
    bannerText: [16, 27, 61],
    font: 'helvetica',
    headingStyle: 'banner',
  },
  'Creative Resume': {
    primary: [16, 27, 61],
    accent: [20, 184, 166],
    body: [23, 32, 51],
    muted: [100, 116, 139],
    rule: [204, 251, 241],
    bannerBg: [16, 27, 61],
    bannerText: [255, 255, 255],
    font: 'helvetica',
    headingStyle: 'banner',
  },
};

function safeFilename(raw: string, fallback: string): string {
  const clean = (raw || fallback)
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 60);
  return clean || fallback;
}

class A4Writer {
  doc: jsPDF;
  palette: TemplatePalette;
  margin = 16;
  pageWidth = 210;
  pageHeight = 297;
  contentWidth = 178;
  y = 16;
  bottomLimit = 281;

  constructor(palette: TemplatePalette) {
    this.doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });
    this.palette = palette;
    this.doc.setFont(palette.font, 'normal');
  }

  ensureSpace(heightMm: number): void {
    if (this.y + heightMm > this.bottomLimit) {
      this.doc.addPage('a4', 'portrait');
      this.y = this.margin;
    }
  }

  addPageNumbers(footerLabel: string): void {
    const total = this.doc.getNumberOfPages();
    for (let i = 1; i <= total; i++) {
      this.doc.setPage(i);
      this.doc.setDrawColor(...this.palette.rule);
      this.doc.setLineWidth(0.2);
      this.doc.line(this.margin, 286, this.pageWidth - this.margin, 286);
      this.doc.setFont(this.palette.font, 'normal');
      this.doc.setFontSize(8);
      this.doc.setTextColor(...this.palette.muted);
      this.doc.text(pdfText(footerLabel), this.margin, 290.5);
      this.doc.text(`Page ${i} of ${total}`, this.pageWidth - this.margin, 290.5, { align: 'right' });
    }
  }

  drawSectionHeader(title: string): void {
    // Keep heading with at least 18mm of following content
    this.ensureSpace(22);
    this.y += 4;
    this.doc.setFont(this.palette.font, 'bold');
    this.doc.setFontSize(10.5);
    this.doc.setTextColor(...this.palette.primary);
    this.doc.text(pdfText(title.toUpperCase()), this.margin, this.y);
    this.y += 1.8;
    if (this.palette.headingStyle === 'classic') {
      this.doc.setDrawColor(...this.palette.primary);
      this.doc.setLineWidth(0.4);
      this.doc.line(this.margin, this.y, this.pageWidth - this.margin, this.y);
    } else {
      this.doc.setDrawColor(...this.palette.accent);
      this.doc.setLineWidth(0.5);
      this.doc.line(this.margin, this.y, this.margin + 18, this.y);
      this.doc.setDrawColor(...this.palette.rule);
      this.doc.setLineWidth(0.25);
      this.doc.line(this.margin + 18, this.y, this.pageWidth - this.margin, this.y);
    }
    this.y += 5;
  }

  writeParagraph(text: string, fontSize = 9.5, color?: [number, number, number], lineHeight = 4.6): void {
    const cleaned = pdfText(text).trim();
    if (!cleaned) return;
    this.doc.setFont(this.palette.font, 'normal');
    this.doc.setFontSize(fontSize);
    this.doc.setTextColor(...(color || this.palette.body));
    const lines = this.doc.splitTextToSize(cleaned, this.contentWidth) as string[];
    for (const line of lines) {
      this.ensureSpace(lineHeight + 1);
      this.doc.text(line, this.margin, this.y);
      this.y += lineHeight;
    }
  }

  writeClickableLinks(links: Array<{ label: string; url: string }>): void {
    const valid = links.filter((l) => isSafeUrl(l.url));
    if (valid.length === 0) return;
    this.ensureSpace(6);
    this.doc.setFont(this.palette.font, 'normal');
    this.doc.setFontSize(8.5);
    let x = this.margin;
    const lineH = 4.5;
    for (let i = 0; i < valid.length; i++) {
      const item = valid[i];
      const display = pdfText(item.label || item.url);
      const textW = this.doc.getTextWidth(display);
      const sep = i < valid.length - 1 ? '  |  ' : '';
      const sepW = this.doc.getTextWidth(sep);

      if (x + textW > this.pageWidth - this.margin && x > this.margin) {
        this.y += lineH;
        this.ensureSpace(lineH);
        x = this.margin;
      }

      this.doc.setTextColor(...this.palette.accent);
      this.doc.text(display, x, this.y);
      this.doc.link(x, this.y - 3, textW, 4.2, { url: item.url });
      x += textW;
      if (sep) {
        this.doc.setTextColor(...this.palette.muted);
        this.doc.text(sep, x, this.y);
        x += sepW;
      }
    }
    this.y += lineH + 0.5;
  }

  drawContactLine(items: Array<{ label: string; url?: string }>): void {
    const filtered = items.filter((item) => item.label.trim().length > 0);
    if (filtered.length === 0) return;
    this.doc.setFont(this.palette.font, 'normal');
    this.doc.setFontSize(8.5);
    let x = this.margin;
    const isDarkBanner =
      this.palette.bannerBg !== null &&
      this.palette.bannerBg[0] < 80;
    const textCol: [number, number, number] = isDarkBanner ? [226, 232, 240] : this.palette.muted;
    const linkCol: [number, number, number] = isDarkBanner ? [153, 246, 228] : this.palette.accent;

    for (let i = 0; i < filtered.length; i++) {
      const item = filtered[i];
      const text = pdfText(item.label);
      const w = this.doc.getTextWidth(text);
      const sep = i < filtered.length - 1 ? '  /  ' : '';
      const sepW = this.doc.getTextWidth(sep);

      if (x + w > this.pageWidth - this.margin && x > this.margin) {
        this.y += 4.3;
        x = this.margin;
      }

      if (item.url && isSafeUrl(item.url)) {
        this.doc.setTextColor(...linkCol);
        this.doc.text(text, x, this.y);
        this.doc.link(x, this.y - 3, w, 4, { url: item.url });
      } else {
        this.doc.setTextColor(...textCol);
        this.doc.text(text, x, this.y);
      }
      x += w;
      if (sep) {
        this.doc.setTextColor(...textCol);
        this.doc.text(sep, x, this.y);
        x += sepW;
      }
    }
    this.y += 5;
  }
}

function buildContactItems(
  payload: PortfolioPayload | ResumePayload,
  accountEmail: string
): Array<{ label: string; url?: string }> {
  const items: Array<{ label: string; url?: string }> = [];
  if (payload.include_email && accountEmail) {
    items.push({ label: accountEmail, url: `mailto:${accountEmail}` });
  }
  if (payload.contact_phone?.trim()) {
    items.push({ label: payload.contact_phone.trim() });
  }
  if (payload.contact_location?.trim()) {
    items.push({ label: payload.contact_location.trim() });
  }
  if (payload.contact_website?.trim()) {
    items.push({ label: payload.contact_website.trim().replace(/^https?:\/\//, ''), url: payload.contact_website.trim() });
  }
  if (payload.contact_linkedin?.trim()) {
    items.push({ label: 'LinkedIn', url: payload.contact_linkedin.trim() });
  }
  if (payload.contact_github?.trim()) {
    items.push({ label: 'GitHub', url: payload.contact_github.trim() });
  }
  return items;
}

export async function generatePortfolioPdf(params: {
  template: PortfolioTemplate;
  payload: PortfolioPayload;
  accountEmail: string;
  projects: Project[];
  achievements: Achievement[];
  certificates: Certificate[];
  title: string;
}): Promise<void> {
  const { template, payload, accountEmail, projects, achievements, certificates, title } = params;
  const palette = PORTFOLIO_PALETTES[template] || PORTFOLIO_PALETTES['Modern Minimal'];
  const w = new A4Writer(palette);
  const contactItems = buildContactItems(payload, accountEmail);

  // Header block
  if (palette.bannerBg) {
    const bannerH = contactItems.length > 0 ? 39 : 32;
    w.doc.setFillColor(...palette.bannerBg);
    w.doc.rect(0, 0, w.pageWidth, bannerH, 'F');
    w.y = 16;
    w.doc.setFont(palette.font, 'bold');
    w.doc.setFontSize(22);
    w.doc.setTextColor(...palette.bannerText);
    w.doc.text(pdfText(payload.display_name || 'Untitled Portfolio'), w.margin, w.y);
    w.y += 6.5;
    if (payload.tagline.trim()) {
      w.doc.setFont(palette.font, 'normal');
      w.doc.setFontSize(10.5);
      const isDark = palette.bannerBg[0] < 80;
      w.doc.setTextColor(...(isDark ? ([204, 251, 241] as [number, number, number]) : palette.muted));
      w.doc.text(pdfText(payload.tagline), w.margin, w.y);
      w.y += 6;
    }
    w.drawContactLine(contactItems);
    w.y = bannerH + 8;
  } else {
    w.doc.setFont(palette.font, 'bold');
    w.doc.setFontSize(22);
    w.doc.setTextColor(...palette.primary);
    w.doc.text(pdfText(payload.display_name || 'Untitled Portfolio'), w.margin, w.y);
    w.y += 6;
    if (payload.tagline.trim()) {
      w.doc.setFont(palette.font, 'normal');
      w.doc.setFontSize(10.5);
      w.doc.setTextColor(...palette.muted);
      w.doc.text(pdfText(payload.tagline), w.margin, w.y);
      w.y += 5.5;
    }
    // Reset bannerBg null contact style safely
    w.drawContactLine(contactItems);
    w.doc.setDrawColor(...palette.rule);
    w.doc.setLineWidth(0.35);
    w.doc.line(w.margin, w.y, w.pageWidth - w.margin, w.y);
    w.y += 6;
  }

  const selectedProjects = payload.selected_project_ids
    .map((id) => projects.find((p) => p.id === id))
    .filter((p): p is Project => Boolean(p));
  const selectedAchievements = payload.selected_achievement_ids
    .map((id) => achievements.find((a) => a.id === id))
    .filter((a): a is Achievement => Boolean(a));
  const selectedCertificates = payload.selected_certificate_ids
    .map((id) => certificates.find((c) => c.id === id))
    .filter((c): c is Certificate => Boolean(c));

  for (const section of payload.section_order) {
    if (section === 'about' && payload.about_text.trim()) {
      w.drawSectionHeader('About');
      w.writeParagraph(payload.about_text, 9.8, palette.body, 5);
      w.y += 2;
    }

    if (section === 'projects' && selectedProjects.length > 0) {
      w.drawSectionHeader('Selected Projects');
      for (const proj of selectedProjects) {
        w.ensureSpace(24);
        w.doc.setFont(palette.font, 'bold');
        w.doc.setFontSize(11);
        w.doc.setTextColor(...palette.primary);
        const titleStr = pdfText(proj.title);
        w.doc.text(titleStr, w.margin, w.y);
        if (proj.year) {
          w.doc.setFont(palette.font, 'normal');
          w.doc.setFontSize(9);
          w.doc.setTextColor(...palette.muted);
          w.doc.text(pdfText(proj.year), w.pageWidth - w.margin, w.y, { align: 'right' });
        }
        w.y += 4.5;

        const metaParts = [proj.category, proj.role_contribution].filter(Boolean);
        if (metaParts.length > 0) {
          w.doc.setFont(palette.font, 'italic');
          w.doc.setFontSize(8.8);
          w.doc.setTextColor(...palette.muted);
          w.doc.text(pdfText(metaParts.join('  |  ')), w.margin, w.y);
          w.y += 4.3;
        }

        if (proj.description.trim()) {
          w.writeParagraph(proj.description, 9.3, palette.body, 4.4);
          w.y += 0.8;
        }
        if (proj.technologies.trim()) {
          w.doc.setFont(palette.font, 'normal');
          w.doc.setFontSize(8.5);
          w.doc.setTextColor(...palette.muted);
          const techLines = w.doc.splitTextToSize(
            pdfText(`Tools & Stack: ${proj.technologies}`),
            w.contentWidth
          ) as string[];
          for (const line of techLines) {
            w.ensureSpace(4.2);
            w.doc.text(line, w.margin, w.y);
            w.y += 4;
          }
        }
        if (proj.links.length > 0) {
          w.writeClickableLinks(
            proj.links.map((l) => ({ label: l.label || l.type, url: l.url }))
          );
        }

        if (proj.media_signed_url) {
          const img = await fetchImageAsDataUrl(proj.media_signed_url);
          if (img) {
            const maxW = 90;
            const maxH = 52;
            const ratio = Math.min(maxW / img.width, maxH / img.height);
            const drawW = img.width * ratio;
            const drawH = img.height * ratio;
            w.ensureSpace(drawH + 6);
            w.doc.addImage(img.dataUrl, img.format, w.margin, w.y + 1, drawW, drawH);
            w.y += drawH + 4;
          }
        }

        w.y += 3.5;
      }
    }

    if (section === 'achievements' && selectedAchievements.length > 0) {
      w.drawSectionHeader('Achievements');
      for (const ach of selectedAchievements) {
        w.ensureSpace(16);
        w.doc.setFont(palette.font, 'bold');
        w.doc.setFontSize(10.2);
        w.doc.setTextColor(...palette.primary);
        w.doc.text(pdfText(ach.title), w.margin, w.y);
        if (ach.date_year) {
          w.doc.setFont(palette.font, 'normal');
          w.doc.setFontSize(8.8);
          w.doc.setTextColor(...palette.muted);
          w.doc.text(pdfText(ach.date_year), w.pageWidth - w.margin, w.y, { align: 'right' });
        }
        w.y += 4.3;
        if (ach.event_organization) {
          w.doc.setFont(palette.font, 'normal');
          w.doc.setFontSize(8.8);
          w.doc.setTextColor(...palette.muted);
          w.doc.text(pdfText(ach.event_organization), w.margin, w.y);
          w.y += 4.2;
        }
        if (ach.description) {
          w.writeParagraph(ach.description, 9.2, palette.body, 4.3);
        }
        if (ach.evidence_url && isSafeUrl(ach.evidence_url)) {
          w.writeClickableLinks([{ label: 'View Evidence', url: ach.evidence_url }]);
        }
        w.y += 2.5;
      }
    }

    if (section === 'certificates' && selectedCertificates.length > 0) {
      w.drawSectionHeader('Certificates');
      for (const cert of selectedCertificates) {
        w.ensureSpace(14);
        w.doc.setFont(palette.font, 'bold');
        w.doc.setFontSize(10);
        w.doc.setTextColor(...palette.primary);
        w.doc.text(pdfText(cert.title), w.margin, w.y);
        if (cert.date_year) {
          w.doc.setFont(palette.font, 'normal');
          w.doc.setFontSize(8.8);
          w.doc.setTextColor(...palette.muted);
          w.doc.text(pdfText(cert.date_year), w.pageWidth - w.margin, w.y, { align: 'right' });
        }
        w.y += 4.2;
        w.doc.setFont(palette.font, 'normal');
        w.doc.setFontSize(8.8);
        w.doc.setTextColor(...palette.muted);
        w.doc.text(pdfText(`Issued by ${cert.issuer}`), w.margin, w.y);
        w.y += 4.5;

        if (
          payload.include_certificate_images &&
          cert.signed_url &&
          cert.mime_type.startsWith('image/')
        ) {
          const img = await fetchImageAsDataUrl(cert.signed_url);
          if (img) {
            const maxW = 110;
            const maxH = 68;
            const ratio = Math.min(maxW / img.width, maxH / img.height);
            const drawW = img.width * ratio;
            const drawH = img.height * ratio;
            w.ensureSpace(drawH + 6);
            w.doc.addImage(img.dataUrl, img.format, w.margin, w.y, drawW, drawH);
            w.y += drawH + 5;
          }
        }
        w.y += 2;
      }
    }
  }

  w.addPageNumbers(`${pdfText(payload.display_name || title)} — Portfolio`);
  w.doc.save(`${safeFilename(title || payload.display_name, 'Proflio_Portfolio')}.pdf`);
}

export async function generateResumePdf(params: {
  template: ResumeTemplate;
  payload: ResumePayload;
  accountEmail: string;
  projects: Project[];
  achievements: Achievement[];
  certificates: Certificate[];
  title: string;
}): Promise<void> {
  const { template, payload, accountEmail, projects, achievements, certificates, title } = params;
  const palette = RESUME_PALETTES[template] || RESUME_PALETTES['Modern Professional'];
  const w = new A4Writer(palette);
  const contactItems = buildContactItems(payload, accountEmail);

  // Header block
  if (palette.bannerBg) {
    const isDark = palette.bannerBg[0] < 80;
    const bannerH = contactItems.length > 0 ? 33 : 27;
    w.doc.setFillColor(...palette.bannerBg);
    w.doc.rect(0, 0, w.pageWidth, bannerH, 'F');
    w.y = 13.5;
    w.doc.setFont(palette.font, 'bold');
    w.doc.setFontSize(20);
    w.doc.setTextColor(...palette.bannerText);
    w.doc.text(pdfText(payload.display_name || 'Your Name'), w.margin, w.y);
    w.y += 5.5;
    if (payload.headline.trim()) {
      w.doc.setFont(palette.font, 'normal');
      w.doc.setFontSize(10);
      w.doc.setTextColor(...(isDark ? ([204, 251, 241] as [number, number, number]) : palette.muted));
      w.doc.text(pdfText(payload.headline), w.margin, w.y);
      w.y += 5.2;
    }
    w.drawContactLine(contactItems);
    w.y = bannerH + 6;
  } else {
    w.doc.setFont(palette.font, 'bold');
    w.doc.setFontSize(20);
    w.doc.setTextColor(...palette.primary);
    w.doc.text(pdfText(payload.display_name || 'Your Name'), w.margin, w.y);
    w.y += 5.2;
    if (payload.headline.trim()) {
      w.doc.setFont(palette.font, 'normal');
      w.doc.setFontSize(10);
      w.doc.setTextColor(...palette.muted);
      w.doc.text(pdfText(payload.headline), w.margin, w.y);
      w.y += 4.8;
    }
    w.drawContactLine(contactItems);
    w.doc.setDrawColor(...palette.rule);
    w.doc.setLineWidth(0.3);
    w.doc.line(w.margin, w.y - 1, w.pageWidth - w.margin, w.y - 1);
    w.y += 3;
  }

  const selectedProjects = payload.selected_project_ids
    .map((id) => projects.find((p) => p.id === id))
    .filter((p): p is Project => Boolean(p));
  const selectedAchievements = payload.selected_achievement_ids
    .map((id) => achievements.find((a) => a.id === id))
    .filter((a): a is Achievement => Boolean(a));
  const selectedCertificates = payload.selected_certificate_ids
    .map((id) => certificates.find((c) => c.id === id))
    .filter((c): c is Certificate => Boolean(c));

  for (const section of payload.section_order) {
    if (section === 'summary' && payload.summary.trim()) {
      w.drawSectionHeader('Summary');
      w.writeParagraph(payload.summary, 9.4, palette.body, 4.3);
      w.y += 1.5;
    }

    if (section === 'education' && payload.education.length > 0) {
      w.drawSectionHeader('Education');
      for (const edu of payload.education) {
        if (!edu.institution && !edu.qualification && !edu.course_class) continue;
        w.ensureSpace(12);
        w.doc.setFont(palette.font, 'bold');
        w.doc.setFontSize(9.8);
        w.doc.setTextColor(...palette.primary);
        w.doc.text(pdfText(edu.institution || 'Institution'), w.margin, w.y);
        if (edu.year_duration) {
          w.doc.setFont(palette.font, 'normal');
          w.doc.setFontSize(8.8);
          w.doc.setTextColor(...palette.muted);
          w.doc.text(pdfText(edu.year_duration), w.pageWidth - w.margin, w.y, { align: 'right' });
        }
        w.y += 4.1;
        const sub = [edu.qualification, edu.course_class].filter(Boolean).join(' — ');
        if (sub) {
          w.doc.setFont(palette.font, 'normal');
          w.doc.setFontSize(9.1);
          w.doc.setTextColor(...palette.body);
          w.doc.text(pdfText(sub), w.margin, w.y);
          w.y += 4.5;
        }
        w.y += 1.2;
      }
    }

    if (section === 'experience' && payload.experience.length > 0) {
      w.drawSectionHeader('Experience');
      for (const exp of payload.experience) {
        if (!exp.role && !exp.organization) continue;
        w.ensureSpace(14);
        w.doc.setFont(palette.font, 'bold');
        w.doc.setFontSize(9.8);
        w.doc.setTextColor(...palette.primary);
        w.doc.text(pdfText([exp.role, exp.organization].filter(Boolean).join(' · ')), w.margin, w.y);
        if (exp.duration) {
          w.doc.setFont(palette.font, 'normal');
          w.doc.setFontSize(8.8);
          w.doc.setTextColor(...palette.muted);
          w.doc.text(pdfText(exp.duration), w.pageWidth - w.margin, w.y, { align: 'right' });
        }
        w.y += 4.2;
        if (exp.description) {
          w.writeParagraph(exp.description, 9.1, palette.body, 4.1);
        }
        w.y += 2;
      }
    }

    if (section === 'projects' && selectedProjects.length > 0) {
      w.drawSectionHeader('Selected Projects');
      for (const proj of selectedProjects) {
        w.ensureSpace(15);
        w.doc.setFont(palette.font, 'bold');
        w.doc.setFontSize(9.8);
        w.doc.setTextColor(...palette.primary);
        w.doc.text(pdfText(proj.title), w.margin, w.y);
        if (proj.year) {
          w.doc.setFont(palette.font, 'normal');
          w.doc.setFontSize(8.8);
          w.doc.setTextColor(...palette.muted);
          w.doc.text(pdfText(proj.year), w.pageWidth - w.margin, w.y, { align: 'right' });
        }
        w.y += 4;
        const meta = [proj.role_contribution, proj.technologies].filter(Boolean).join('  |  ');
        if (meta) {
          w.doc.setFont(palette.font, 'italic');
          w.doc.setFontSize(8.4);
          w.doc.setTextColor(...palette.muted);
          const metaLines = w.doc.splitTextToSize(pdfText(meta), w.contentWidth) as string[];
          for (const line of metaLines) {
            w.ensureSpace(4);
            w.doc.text(line, w.margin, w.y);
            w.y += 3.8;
          }
        }
        if (proj.description) {
          w.writeParagraph(proj.description, 9.1, palette.body, 4.1);
        }
        if (proj.links.length > 0) {
          w.writeClickableLinks(proj.links.map((l) => ({ label: l.label || l.type, url: l.url })));
        }
        w.y += 1.8;
      }
    }

    if (section === 'skills' && payload.skills.length > 0) {
      w.drawSectionHeader('Skills');
      w.writeParagraph(payload.skills.join(', '), 9.2, palette.body, 4.3);
      w.y += 1.5;
    }

    if (section === 'achievements' && selectedAchievements.length > 0) {
      w.drawSectionHeader('Achievements');
      for (const ach of selectedAchievements) {
        w.ensureSpace(11);
        w.doc.setFont(palette.font, 'bold');
        w.doc.setFontSize(9.5);
        w.doc.setTextColor(...palette.primary);
        w.doc.text(pdfText(ach.title), w.margin, w.y);
        if (ach.date_year) {
          w.doc.setFont(palette.font, 'normal');
          w.doc.setFontSize(8.6);
          w.doc.setTextColor(...palette.muted);
          w.doc.text(pdfText(ach.date_year), w.pageWidth - w.margin, w.y, { align: 'right' });
        }
        w.y += 3.9;
        const details = [ach.event_organization, ach.description].filter(Boolean).join(' — ');
        if (details) {
          w.writeParagraph(details, 9.0, palette.body, 4.1);
        }
        if (ach.evidence_url && isSafeUrl(ach.evidence_url)) {
          w.writeClickableLinks([{ label: 'Evidence', url: ach.evidence_url }]);
        }
        w.y += 1.2;
      }
    }

    if (section === 'certificates' && selectedCertificates.length > 0) {
      w.drawSectionHeader('Certificates');
      for (const cert of selectedCertificates) {
        w.ensureSpace(8);
        w.doc.setFont(palette.font, 'normal');
        w.doc.setFontSize(9.2);
        w.doc.setTextColor(...palette.body);
        w.doc.text(pdfText(`${cert.title} — ${cert.issuer}`), w.margin, w.y);
        if (cert.date_year) {
          w.doc.setTextColor(...palette.muted);
          w.doc.text(pdfText(cert.date_year), w.pageWidth - w.margin, w.y, { align: 'right' });
        }
        w.y += 4.3;
      }
      w.y += 1;
    }

    if (section === 'optional' && payload.optional_sections.length > 0) {
      for (const opt of payload.optional_sections) {
        if (!opt.content.trim()) continue;
        w.drawSectionHeader(opt.heading);
        w.writeParagraph(opt.content, 9.1, palette.body, 4.2);
        w.y += 1.2;
      }
    }
  }

  w.addPageNumbers(`${pdfText(payload.display_name || title)} — Resume`);
  w.doc.save(`${safeFilename(title || payload.display_name, 'Proflio_Resume')}.pdf`);
}
