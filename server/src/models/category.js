import { defineModel } from '../db/model.js';

const Category = defineModel({
  name: 'Category',
  table: 'categories',
  fields: {
    slug: { col: 'slug', type: 'string' },
    name: { col: 'name', type: 'string' },
    description: { col: 'description', type: 'string', default: '' },
    icon: { col: 'icon', type: 'string', default: 'gamepad' },
    accent: { col: 'accent', type: 'string', default: '#7c3aed' },
    cover: { col: 'cover', type: 'string', default: '' },
    order: { col: 'order', type: 'int', default: 0 },
  },
});

export default Category;
export { Category };
