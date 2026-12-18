import { useParams } from 'react-router-dom';
import { isValidShareCode, normalizeCode } from './codes';

// Reads :code from the URL. Only a strictly valid code is ever used in a database path.
export const useCodeParam = (): { code: string; valid: boolean } => {
  const { code: raw = '' } = useParams();
  let decoded = raw;
  try {
    decoded = decodeURIComponent(raw);
  } catch {
    /* malformed % sequence: it fails validation below */
  }
  const code = normalizeCode(decoded);
  return { code, valid: isValidShareCode(code) };
};
