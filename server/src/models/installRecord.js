import { defineModel } from '../db/model.js';

export const STATUS = ['not_installed', 'queued', 'installing', 'installed', 'update_available'];

const InstallRecord = defineModel({
  name: 'InstallRecord', table: 'install_records',
  fields: {
    user: { col: 'user_id', type: 'id' },
    game: { col: 'game_id', type: 'id' },
    status: { col: 'status', type: 'string', default: 'not_installed' },
    installDir: { col: 'install_dir', type: 'string', default: '' },
    installedAt: { col: 'installed_at', type: 'date', default: null },
    notes: { col: 'notes', type: 'string', default: '' },
  },
  refs: { user: 'User', game: 'Game' },
});
export default InstallRecord;
export { InstallRecord };
