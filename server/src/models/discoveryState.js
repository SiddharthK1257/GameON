import { defineModel } from '../db/model.js';

const CAP = 400;
function cap(arr) { if (Array.isArray(arr) && arr.length > CAP) arr.splice(0, arr.length - CAP); }

const DiscoveryState = defineModel({
  name: 'DiscoveryState', table: 'discovery_states',
  fields: {
    user: { col: 'user_id', type: 'id' },
    queue: { col: 'queue_json', type: 'json', jsonArray: true, default: [] },
    generatedAt: { col: 'generated_at', type: 'date', default: null },
    seen: { col: 'seen_json', type: 'json', jsonArray: true, default: [] },
    interested: { col: 'interested_json', type: 'json', jsonArray: true, default: [] },
    notInterested: { col: 'not_interested_json', type: 'json', jsonArray: true, default: [] },
  },
  refs: { user: 'User' },
  hooks: {
    beforeSave(doc) { cap(doc.interested); cap(doc.notInterested); cap(doc.seen); },
  },
});
export default DiscoveryState;
export { DiscoveryState };
