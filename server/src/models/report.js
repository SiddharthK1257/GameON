import { defineModel } from '../db/model.js';

const Report = defineModel({
  name: 'Report', table: 'reports',
  fields: {
    reporter: { col: 'reporter_id', type: 'id' },
    targetType: { col: 'target_type', type: 'string' },
    targetId: { col: 'target_id', type: 'id' },
    reason: { col: 'reason', type: 'string' },
    details: { col: 'details', type: 'string', default: '' },
    status: { col: 'status', type: 'string', default: 'open' },
    resolvedBy: { col: 'resolved_by', type: 'id', default: null },
    resolutionNote: { col: 'resolution_note', type: 'string', default: '' },
  },
  refs: { reporter: 'User', resolvedBy: 'User' },
});
export default Report;
export { Report };
