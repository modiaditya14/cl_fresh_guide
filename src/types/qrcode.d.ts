// The one function the PDF uses from the "qrcode" package, which ships without types.
declare module 'qrcode' {
  const QRCode: {
    toString(text: string, options: { type: 'svg'; margin?: number; errorCorrectionLevel?: 'L' | 'M' | 'Q' | 'H' }): Promise<string>;
  };
  export default QRCode;
}
