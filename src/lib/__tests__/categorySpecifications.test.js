import { describe, expect, it } from 'vitest';
import {
  applySpecificationTemplate,
  getSpecificationTemplateForCategory,
} from '../categorySpecifications';

describe('getSpecificationTemplateForCategory', () => {
  it('prefers specific subcategory templates such as Mouse over generic Electronics', () => {
    const specs = getSpecificationTemplateForCategory({
      categoryName: 'Electronics',
      subcategoryName: 'Wireless Gaming Mouse',
    });
    const keys = specs.map((s) => s.key);
    expect(keys).toContain('Sensor Type');
    expect(keys).toContain('Max DPI');
    expect(keys).toContain('Polling Rate');
  });

  it('matches root category templates case-insensitively', () => {
    const clothingSpecs = getSpecificationTemplateForCategory({
      categoryName: 'Clothing and Fashion',
      subcategoryName: '',
    });
    expect(clothingSpecs.map((s) => s.key)).toContain('Fabric / Material');
    expect(clothingSpecs.map((s) => s.key)).toContain('Wash Care');

    const furnitureSpecs = getSpecificationTemplateForCategory({
      categoryName: 'Furniture',
    });
    expect(furnitureSpecs.map((s) => s.key)).toContain('Dimensions (L x W x H)');

    const penSpecs = getSpecificationTemplateForCategory({
      categoryName: 'Stationery & Office',
      subcategoryName: 'Pens & Writing',
      productTitle: 'XO Ball Pen',
    });
    expect(penSpecs.map((s) => s.key)).toContain('Ink Color');
    expect(penSpecs.map((s) => s.key)).toContain('Tip Size');
    expect(penSpecs.map((s) => s.key)).toContain('Pack Size');
  });
});

describe('applySpecificationTemplate', () => {
  it('keeps non-empty user values, drops stale empty keys, and appends missing category keys', () => {
    const result = applySpecificationTemplate(
      [
        { key: 'Brand Warranty', value: '3 Years' },
        { key: 'Fabric / Material', value: '' },
      ],
      [
        { key: 'Sensor Type', placeholder: '' },
        { key: 'Brand Warranty', placeholder: '' },
      ]
    );

    expect(result).toEqual([
      { key: 'Brand Warranty', value: '3 Years' },
      { key: 'Sensor Type', value: '' },
    ]);
  });
});
