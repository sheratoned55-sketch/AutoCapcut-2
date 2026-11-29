// "My templates": the user combines templates already on the timeline (title +
// date slate + source credit, for example) into one reusable template, saved
// on this PC for every project. Adding it places each layer at its offset.
import { MyTemplate, MyTemplateLayer, TemplateInstance } from '../types';
import { genId } from './fs';
import { newTemplateInstance, templateDef } from './templates';

/** Combine timeline instances (any order) into a template; offsets are relative to the earliest one. */
export function combineInstances(insts: TemplateInstance[], name: string): MyTemplate {
  const sorted = [...insts].sort((a, b) => a.start - b.start);
  const t0 = sorted[0]?.start || 0;
  const layers: MyTemplateLayer[] = sorted.map((t) => ({
    templateId: t.templateId,
    offset: Math.round((t.start - t0) * 100) / 100,
    duration: Math.round(t.duration * 100) / 100,
    texts: { ...t.texts },
    look: t.look, anim: t.anim,
    speed: t.speed, easing: t.easing, sfx: t.sfx,
    images: t.images?.map((r) => (r && r.startsWith('blob:') ? r : '')),
  }));
  return { id: 'mytpl_' + genId(), name: name.trim() || 'My template', createdAt: Date.now(), layers };
}

/** Timeline instances for a saved template placed at `at` (clipped to the video length). */
export function instantiate(tpl: MyTemplate, at: number, total: number): TemplateInstance[] {
  const group = 'grp_' + genId();
  const out: TemplateInstance[] = [];
  for (const l of tpl.layers) {
    if (!templateDef(l.templateId)) continue;
    const start = at + l.offset;
    if (total > 0 && start >= total - 0.5) continue;
    const inst = newTemplateInstance(l.templateId, start);
    inst.duration = total > 0 ? Math.min(l.duration, total - start) : l.duration;
    inst.texts = { ...inst.texts, ...l.texts };
    inst.look = l.look; inst.anim = l.anim;
    inst.speed = l.speed; inst.easing = l.easing; inst.sfx = l.sfx;
    if (l.images?.some(Boolean)) inst.images = l.images;
    inst.group = group;
    out.push(inst);
  }
  return out;
}

/** Total length of a saved template. */
export const myTemplateLength = (tpl: MyTemplate) => tpl.layers.reduce((m, l) => Math.max(m, l.offset + l.duration), 0);
