import { loadModule } from '../../i18n';

export const tr = await loadModule<typeof import('../../i18n/locales/ar/scheduling.json')>('scheduling');
