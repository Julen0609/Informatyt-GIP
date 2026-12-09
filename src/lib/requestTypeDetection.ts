export type RequestType = 
  | 'minor_bug' | 'major_bug'
  | 'minor_visual_bug' | 'major_visual_bug'
  | 'minor_saving_bug' | 'major_saving_bug'
  | 'minor_responsive_bug' | 'major_responsive_bug'
  | 'minor_improvement' | 'major_improvement'
  | 'minor_feature' | 'major_feature';

export function detectRequestTypeFromTitle(title: string): RequestType | null {
  if (!title) return null;
  const t = title.toLowerCase();

  if (t.includes('visuel') || t.includes('style') || t.includes('css') || t.includes('couleur') || t.includes('align')) {
    return 'minor_visual_bug';
  }
  if (t.includes('mobile') || t.includes('responsive') || t.includes('tablette') || t.includes('ecran') || t.includes('écran')) {
    return 'minor_responsive_bug';
  }
  if (t.includes('sauvegarde') || t.includes('enregistr') || t.includes('perte') || t.includes('save')) {
    return 'minor_saving_bug';
  }
  if (t.includes('bug') || t.includes('erreur') || t.includes('bloqu') || t.includes('crash') || t.includes('problème') || t.includes('probleme')) {
    return 'minor_bug';
  }
  if (t.includes('ajout') || t.includes('nouveau') || t.includes('nouvelle') || t.includes('créer') || t.includes('creer') || t.includes('feature')) {
    return 'minor_feature';
  }
  if (t.includes('amélior') || t.includes('amelior') || t.includes('optimis') || t.includes('ajust')) {
    return 'minor_improvement';
  }

  return null;
}
