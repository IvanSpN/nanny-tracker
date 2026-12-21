/**
 * Копирует текст в буфер обмена. navigator.clipboard есть только в защищённом контексте
 * (HTTPS или localhost), а прод сейчас открывается по HTTP — тогда копируем через
 * скрытое поле и execCommand, это работает и в iOS Safari.
 */
export async function copyText(text: string): Promise<boolean> {
  if (window.isSecureContext && navigator.clipboard) {
    try {
      await navigator.clipboard.writeText(text);

      return true;
    } catch {
      // Падаем в запасной способ ниже.
    }
  }

  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.setAttribute('readonly', '');
  // 16px — чтобы iOS не увеличивал страницу при фокусе; поле за пределами экрана.
  textarea.style.cssText = 'position:fixed;top:0;left:-9999px;font-size:16px;opacity:0;';
  document.body.appendChild(textarea);
  textarea.focus();
  textarea.setSelectionRange(0, text.length);

  try {
    return document.execCommand('copy');
  } catch {
    return false;
  } finally {
    document.body.removeChild(textarea);
  }
}
