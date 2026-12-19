import QRCode from "qrcode";

/**
 * Devuelve una data URL PNG para mostrar el QR CoDi auténtico.
 * Si Pey envía qrImage (base64 PNG), se normaliza como data URL.
 * Si qrImage es null (P03), se renderiza exactamente qrString de Pey (sin inventar formato).
 */
export async function resolveAuthenticQrDataUrl(params: {
  qrString: string;
  qrImage?: string | null;
}): Promise<string> {
  if (params.qrImage && params.qrImage.trim().length > 0) {
    const trimmed = params.qrImage.trim();
    if (trimmed.startsWith("data:image/")) {
      return trimmed;
    }
    return `data:image/png;base64,${trimmed}`;
  }

  return QRCode.toDataURL(params.qrString, {
    errorCorrectionLevel: "M",
    margin: 2,
    width: 320,
    color: {
      dark: "#102E2B",
      light: "#FFFFFF",
    },
  });
}
