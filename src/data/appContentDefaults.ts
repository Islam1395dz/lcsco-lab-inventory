import type { AppContentConfig, NoticeTone } from '../types/inventory';

export const NOTICE_TONE_OPTIONS: Array<{
  value: NoticeTone;
  labelEn: string;
  labelFr: string;
  swatch: string;
}> = [
  {
    value: 'attention',
    labelEn: 'Attention red',
    labelFr: 'Rouge attention',
    swatch: 'bg-rose-700',
  },
  { value: 'amber', labelEn: 'Amber', labelFr: 'Ambre', swatch: 'bg-amber-400' },
  {
    value: 'emerald',
    labelEn: 'Laboratory green',
    labelFr: 'Vert laboratoire',
    swatch: 'bg-emerald-700',
  },
  { value: 'slate', labelEn: 'Slate', labelFr: 'Ardoise', swatch: 'bg-slate-900' },
];

export const DEFAULT_APP_CONTENT: AppContentConfig = {
  brandTitleEn: 'LCSCO Inventory',
  brandTitleFr: 'LCSCO Inventaire',
  notice: {
    enabled: true,
    tone: 'attention',
    labelEn: 'Laboratory Inventory Notice',
    labelFr: 'Avis — Inventaire du laboratoire',
    itemsEn: [
      'Always return reagents and chemicals to their designated storage locations immediately after use.',
      'Record every reagent consumption in the inventory system, including the quantity used.',
      'Do not leave reagents or laboratory materials in unauthorized locations.',
      'Ensure that inventory records are updated accurately and promptly.',
      'This applies to everyone: Professors, researchers, PhD students, and laboratory staff.',
      'Help us maintain an organized laboratory and accurate inventory records.',
      'Thank you for your cooperation.',
    ],
    itemsFr: [
      'Remettez toujours les réactifs et produits chimiques à leur emplacement de rangement désigné immédiatement après usage.',
      'Enregistrez chaque consommation de réactif dans le système d’inventaire, y compris la quantité utilisée.',
      'Ne laissez pas de réactifs ni de matériel de laboratoire dans des endroits non autorisés.',
      'Veillez à ce que les registres d’inventaire soient mis à jour avec exactitude et rapidité.',
      'Cela s’applique à tous : professeurs, chercheurs, doctorants et personnel du laboratoire.',
      'Aidez-nous à maintenir un laboratoire organisé et des registres d’inventaire exacts.',
      'Merci de votre coopération.',
    ],
  },
};
