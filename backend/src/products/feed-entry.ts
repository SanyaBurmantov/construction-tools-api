export type FeedEntry = {
  id: string;
  slug: string;
  name: string;
  sku: string | null;
  brand: string | null;
  categoryId: string;
  price: number;
  oldPrice: number | null;
  image: string;
  description: string;
};

export function feedDescription(value: string): string {
  const text = value
    .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;|&#160;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/\s+/g, ' ')
    .trim();
  if (text.length <= 500) return text;
  const head = text.slice(0, 500);
  const space = head.lastIndexOf(' ');
  return (
    space > 0 && !/\s/.test(text[500]) ? head.slice(0, space) : head
  ).trimEnd();
}
