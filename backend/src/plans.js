import { query } from './db.js';

function parseBenefits(value) {
  if (typeof value === 'string') return JSON.parse(value);
  return value || [];
}

export async function listPlans() {
  const { rows } = await query(
    `SELECT p.id, p.name, p.description, p.price_cents, p.cuts_included,
            COALESCE(
              json_agg(json_build_object('id', b.id, 'label', b.label) ORDER BY b.sort_order)
              FILTER (WHERE b.id IS NOT NULL),
              '[]'
            ) AS benefits
     FROM plans p
     LEFT JOIN plan_benefits b ON b.plan_id = p.id
     WHERE p.active
     GROUP BY p.id
     ORDER BY p.price_cents`,
  );

  return rows.map((plan) => ({
    id: plan.id,
    name: plan.name,
    description: plan.description,
    priceCents: plan.price_cents,
    cutsIncluded: plan.cuts_included,
    benefits: parseBenefits(plan.benefits),
  }));
}
