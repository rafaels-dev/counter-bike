/**
 * Donations by Pix (Brazil's instant payments). The QR code holds a static
 * "BR Code" (EMV QRCPS, the Central Bank's format): bank apps read the key from
 * it and the donor types the amount. The same text is the "Pix copia e cola".
 */
export const PIX = {
  key: "d62f8246-7996-4393-adb6-f11fa4e5e5a5",
  // Shown by some apps before the payment; the bank shows the account holder anyway.
  name: "COUNTER BIKE",
  city: "BELO HORIZONTE",
};

function field(id: string, value: string): string {
  return id + String(value.length).padStart(2, "0") + value;
}

/** CRC16-CCITT (polynomial 0x1021, initial value 0xFFFF), as the BR Code asks. */
function crc16(text: string): string {
  let crc = 0xffff;
  for (const byte of new TextEncoder().encode(text)) {
    crc ^= byte << 8;
    for (let i = 0; i < 8; i++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

/** The static BR Code for `PIX`, with no amount. */
export function pixPayload(pix = PIX): string {
  const body =
    field("00", "01") +
    field("26", field("00", "br.gov.bcb.pix") + field("01", pix.key)) +
    field("52", "0000") +
    field("53", "986") +
    field("58", "BR") +
    field("59", pix.name.slice(0, 25)) +
    field("60", pix.city.slice(0, 15)) +
    field("62", field("05", "***")) +
    "6304";
  return body + crc16(body);
}
