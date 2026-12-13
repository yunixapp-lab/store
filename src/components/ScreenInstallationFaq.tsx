export const SCREEN_INSTALLATION_FAQ = [
  {
    question: '¿Me recomiendan contratar la instalación al comprar la pantalla?',
    answer: 'Sí. Recomendamos solicitar la pantalla junto con el servicio de instalación de Tapachula Store. Así podemos coordinar la pieza y el trabajo, revisar la compatibilidad del equipo y dar seguimiento desde un mismo lugar.',
  },
  {
    question: '¿La instalación está incluida en el precio de la pantalla?',
    answer: 'No necesariamente. La refacción y la mano de obra se muestran por separado para que conozcas cuánto cuesta cada concepto antes de confirmar.',
  },
  {
    question: '¿Puedo comprar únicamente la pantalla?',
    answer: 'Sí. Puedes comprar la refacción sin contratar instalación. Antes de comprar, verifica el modelo exacto y las características de la pantalla.',
  },
  {
    question: '¿Por qué es recomendable contratar la instalación con Tapachula Store?',
    answer: 'Porque coordinamos la refacción y la instalación en una misma solicitud. También podemos dar seguimiento a tu pedido y atender directamente cualquier inconveniente que nos comuniques.',
  },
  {
    question: '¿Qué revisan antes de entregar mi equipo?',
    answer: 'Se realizan pruebas de funcionamiento de imagen y respuesta táctil, además de una revisión visual del equipo. Te recomendamos comprobar el funcionamiento al recibirlo y comunicar cualquier detalle en ese momento.',
  },
  {
    question: '¿Qué hago si después de recibirlo la pantalla presenta una falla?',
    answer: 'Comunícate directamente con Tapachula Store. Revisaremos personalmente tu caso para entender qué ocurrió y buscar una solución razonable. Cada situación se atiende de manera individual.',
  },
  {
    question: '¿Puedo llevar la pantalla con otro técnico?',
    answer: 'Sí, puedes comprar la refacción y elegir quién la instala. Sin embargo, si deseas que coordinemos y demos seguimiento al trabajo, te recomendamos contratar la instalación al momento de comprar.',
  },
];

export function ScreenInstallationFaq() {
  return (
    <section className="mt-10 rounded-[24px] border border-[#E4E5E9] bg-white p-5 sm:p-7" aria-labelledby="screen-installation-faq">
      <div className="max-w-2xl">
        <p className="text-[10px] font-bold uppercase tracking-[.18em] text-[#98703B]">Compra con orientación</p>
        <h2 id="screen-installation-faq" className="mt-2 text-[25px] font-semibold tracking-[-.04em] text-[#17212B] sm:text-[30px]">Preguntas sobre pantallas e instalación</h2>
        <p className="mt-2 text-[13px] leading-6 text-[#686B72]">Te recomendamos ordenar la instalación junto con tu pantalla para coordinar todo desde Tapachula Store.</p>
      </div>
      <div className="mt-5 divide-y divide-[#E9E9ED]">
        {SCREEN_INSTALLATION_FAQ.map((item) => (
          <details key={item.question} className="group py-4">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-left text-[14px] font-semibold text-[#242830] marker:hidden">
              <span>{item.question}</span>
              <span aria-hidden="true" className="shrink-0 text-xl font-normal text-[#8A1738] transition-transform group-open:rotate-45">+</span>
            </summary>
            <p className="max-w-3xl pt-3 pr-7 text-[13px] leading-6 text-[#686B72]">{item.answer}</p>
          </details>
        ))}
      </div>
      <div className="mt-5 rounded-2xl bg-[#F5F5F7] p-4">
        <p className="text-[13px] font-semibold text-[#242830]">¿Tienes dudas antes de comprar?</p>
        <p className="mt-1 text-[12px] leading-5 text-[#686B72]">Podemos orientarte para elegir la pantalla compatible y confirmar el costo de instalación.</p>
      </div>
    </section>
  );
}
