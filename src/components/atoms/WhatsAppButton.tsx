// wa.me only accepts the full international number (country code, no "+",
// no spaces). Without the 237 prefix WhatsApp cannot resolve the chat.
export const WHATSAPP_NUMBER = "237650241086";
export const WHATSAPP_URL = `https://wa.me/${WHATSAPP_NUMBER}`;

export function WhatsAppButton() {
  return (
    <a
      href={WHATSAPP_URL}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Contactez-nous sur WhatsApp"
      className="fixed bottom-6 right-6 z-50 flex h-14 w-14 items-center justify-center rounded-full bg-[#25D366] shadow-lg transition-transform hover:scale-110"
    >
      <svg
        viewBox="0 0 32 32"
        className="h-8 w-8 fill-white"
        aria-hidden="true"
      >
        <path d="M16.004 3C9.373 3 4 8.373 4 15.004c0 2.65.87 5.1 2.34 7.084L4.6 28.4l6.47-1.7a12.94 12.94 0 0 0 4.934.98h.004C22.63 27.68 28 22.307 28 15.676 28 8.373 22.635 3 16.004 3Zm0 23.4a10.9 10.9 0 0 1-5.56-1.53l-.4-.238-3.84 1.008 1.026-3.744-.26-.386a10.86 10.86 0 0 1-1.67-5.826c0-6.02 4.9-10.92 10.92-10.92 2.918 0 5.66 1.138 7.723 3.202a10.85 10.85 0 0 1 3.197 7.724c0 6.02-4.9 10.68-10.936 10.68Zm5.99-8.174c-.328-.164-1.938-.956-2.238-1.066-.3-.11-.518-.164-.736.164-.218.328-.845 1.066-1.036 1.284-.19.218-.382.246-.71.082-.328-.164-1.386-.51-2.64-1.63-.976-.87-1.635-1.945-1.826-2.273-.19-.328-.02-.505.144-.668.148-.148.328-.382.492-.573.164-.19.218-.328.328-.546.11-.218.055-.41-.027-.573-.082-.164-.736-1.772-1.008-2.428-.266-.64-.536-.554-.736-.564-.19-.008-.41-.01-.628-.01a1.21 1.21 0 0 0-.874.41c-.3.328-1.146 1.12-1.146 2.73 0 1.61 1.174 3.166 1.337 3.384.164.218 2.31 3.527 5.598 4.945.782.338 1.392.54 1.868.69.785.25 1.499.215 2.064.13.63-.094 1.938-.792 2.21-1.556.273-.764.273-1.42.19-1.556-.082-.137-.3-.218-.628-.382Z" />
      </svg>
    </a>
  );
}
