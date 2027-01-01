export type Category = 'expense' | 'other';

// How the model gives its answer: the bare category, or a short reason and then the category.
export const ANSWER_FORMATS = ['word', 'reason'] as const;
export type AnswerFormat = (typeof ANSWER_FORMATS)[number];

// A country's own name, apart so a country setting can fill it later. The examples aren't covered.
const TRANSPORT_CARD = 'bip';

// The categories as the model reads and writes them.
const LABELS: Record<Category, string> = { expense: 'gasto', other: 'otro' };

const OPENINGS: Record<AnswerFormat, string> = {
  word: 'Clasifica cada mensaje en alguna de las categorías. Responde solo con la categoría.',
  reason: 'Clasifica cada mensaje en alguna de las categorías. Responde con una razón corta y después la categoría.',
};

const RULES = `Las categorías son: gasto / otro.

gasto:
- El usuario gastó, pagó o perdió dinero, le robaron o le cobraron.
- El usuario pide anotar un gasto, aunque no diga qué ni cuánto.
- Lo que algo le costó al usuario, contado en pasado, es dinero ya gastado, aunque no diga que pagó algo.
- Gasto indirecto no se considera: si pasó algo que puede hacer que el usuario pague luego, pero no ha mencionado haber gastado ni perdido dinero, elige 'otro'.
- Cargar dinero donde después no se puede sacar, como una tarjeta de transporte (la ${TRANSPORT_CARD}), saldo del teléfono o una tarjeta de regalo, también es un gasto.`;

const OTHER_RULES = `otro: todos los demás mensajes, incluyendo:
- ingresos
- ahorro
- compras planeadas
- gastos que se repiten
- cambiar o borrar algo ya anotado
- preguntas sobre su balance
- precios o números cuando no hubo un pago
- saludos, ruido y cualquier otra cosa`;

// Each message with why it falls in its category.
const EXAMPLES: Record<Category, [message: string, reason: string][]> = {
  expense: [
    ['me compré un jarabe por seis mil', 'compró algo'],
    ['el estacionamiento costó cuatro mil', 'ya le costó, así que lo pagó'],
    ['de los diez mil que traía, dejé tres mil en el almacén', 'parte de su dinero quedó en una tienda'],
    ['puse cinco mil para el regalo de la oficina', 'entregó dinero para algo'],
    ['le metí ocho mil de saldo a la tarjeta del metro', 'ese dinero ya no se puede sacar'],
    ['anótame un gasto', 'pide anotarlo, los detalles vienen después'],
  ],
  other: [
    ['se me rompió la pantalla del celular', 'puede costar dinero después, aún no menciona ninguno'],
    ['mi tía me mandó un pastel', 'lo recibió, no pagó nada'],
    ['la mesa pesa cuarenta kilos', 'el número son kilos, no dinero'],
    ['el libro cuesta doce mil en la librería', 'es un precio a la venta, no pagó nada'],
    ['quiero juntar plata para un computador', 'dinero para guardar, no gastado'],
    ['borra lo último que anoté', 'es sobre algo ya anotado, no un gasto nuevo'],
  ],
};

// An example reads as the answer the model has to give.
const EXAMPLE_LINES: Record<AnswerFormat, (message: string, label: string, reason: string) => string> = {
  word: (message, label) => `- '${message}' → ${label}`,
  reason: (message, label, reason) => `- '${message}'\nRazón: ${reason}\nCategoría: ${label}`,
};

export function routerPrompt(format: AnswerFormat): string {
  const examples = (category: Category) =>
    [
      `Ejemplos de ${LABELS[category]}:`,
      ...EXAMPLES[category].map(([message, reason]) => EXAMPLE_LINES[format](message, LABELS[category], reason)),
    ].join('\n');
  return [OPENINGS[format], RULES, examples('expense'), OTHER_RULES, examples('other')].join('\n\n');
}

// Off for the router: the prompt ends with `otro` examples, so a penalty on recent words may mark `otro`
// down when the category is picked.
export const ROUTER_PENALTIES = { repeat_penalty: 1, frequency_penalty: 0, presence_penalty: 0 };

const CATEGORY_RULE = `("${LABELS.expense}" | "${LABELS.other}")`;

/** The GBNF grammar the answer must match. It blocks thinking. */
export const ROUTER_GRAMMARS: Record<AnswerFormat, string> = {
  word: `root ::= ${CATEGORY_RULE}`,
  reason: `root ::= "Razón: " [^\\n]{1,120} "\\nCategoría: " ${CATEGORY_RULE}`,
};

// Only the expense cases are expenses: what isn't built yet (`future`) is `other` for now.
export const expectedCategory = (feature: string): Category => (feature === 'expense' ? 'expense' : 'other');

/** The category an answer ends with, or null when it holds none. */
export function categoryInText(text: string): Category | null {
  const label = /(?:^|\nCategoría: )(gasto|otro)$/.exec(text.trim())?.[1];
  if (!label) return null;
  return label === LABELS.expense ? 'expense' : 'other';
}
