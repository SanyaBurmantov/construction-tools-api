import { pdfRows, type PdfText } from './pdf-rows'

const MAX_PAGES = 30

/**
 * Текст PDF читается в браузере: файл заявки не уходит на сервер. Библиотека
 * (около 2 МБ) грузится, только когда PDF выбрали. Пусто — это скан.
 */
export async function readPdfRows(data: ArrayBuffer): Promise<string[][]> {
  const [pdfjs, worker] = await Promise.all([
    import('pdfjs-dist/legacy/build/pdf.min.mjs'),
    import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url'),
  ])
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default
  const task = pdfjs.getDocument({ data })
  try {
    const document = await task.promise
    const pages: PdfText[][] = []
    for (let number = 1; number <= Math.min(document.numPages, MAX_PAGES); number++) {
      const page = await document.getPage(number)
      const { items } = await page.getTextContent()
      pages.push(items.flatMap(item => 'str' in item
        ? [{ text: item.str, x: item.transform[4], y: item.transform[5], width: item.width, height: item.height || 10 }]
        : []))
    }
    return pdfRows(pages)
  } finally {
    await task.destroy()
  }
}
