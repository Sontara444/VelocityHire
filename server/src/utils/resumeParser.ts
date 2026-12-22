import path from 'path'
import pdfParse from 'pdf-parse'

const MAX_EXTRACTED_CHARS = 15000

function normalizeText(raw: string): string {
  return raw
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, MAX_EXTRACTED_CHARS)
}

/**
 * Extract plain text from an uploaded PDF or TXT resume buffer.
 */
export async function extractResumeText(
  buffer: Buffer,
  mimetype: string,
  originalname: string
): Promise<string> {
  const ext = path.extname(originalname).toLowerCase()

  if (mimetype === 'text/plain' || ext === '.txt' || ext === '.md') {
    return normalizeText(buffer.toString('utf8'))
  }

  if (mimetype === 'application/pdf' || ext === '.pdf') {
    try {
      const parsed = await pdfParse(buffer)
      return normalizeText(parsed.text || '')
    } catch {
      return ''
    }
  }

  return ''
}
