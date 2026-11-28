/**
 * LuminaMap — Custom Animation Presets & Built-In Defaults Store
 * Persists user-tuned animations in localStorage so presets created or overwritten
 * in Animation Studio (animator.html) immediately appear in the main Mapper (index.html)
 * and can be exported/imported as individual .json files in Google Drive.
 */

export const CUSTOM_ANIMS_STORAGE_KEY = 'luminamap_custom_animations_v1';

export function createDefaultCustomVars() {
  return {
    gravityMode: 'screen', // 'screen' (straight screen down) | 'top_edge' (perpendicular to shape's topmost border)
    gravityScale: 1.0, // 0.0 to 2.5
    bounceScale: 1.0,  // 0.2 to 1.6
    sizeScale: 1.0,    // 0.4 to 2.2
    trailScale: 1.0,   // 0.2 to 2.0 (higher = longer trails)
    sparkScale: 1.0,   // 0.0 to 2.5
    windScale: 1.0,    // 0.0 to 2.5
  };
}

export function loadAnimationStore() {
  try {
    const raw = localStorage.getItem(CUSTOM_ANIMS_STORAGE_KEY);
    if (!raw) return { custom: [], builtinOverrides: {} };
    const parsed = JSON.parse(raw);
    return {
      custom: Array.isArray(parsed.custom) ? parsed.custom : [],
      builtinOverrides: parsed.builtinOverrides && typeof parsed.builtinOverrides === 'object' ? parsed.builtinOverrides : {},
    };
  } catch {
    return { custom: [], builtinOverrides: {} };
  }
}

export function saveAnimationStore(store) {
  try {
    localStorage.setItem(CUSTOM_ANIMS_STORAGE_KEY, JSON.stringify(store));
  } catch (err) {
    console.warn('Could not save custom animations store:', err);
  }
}

export function saveAsNewCustomAnimation(name, config) {
  const store = loadAnimationStore();
  const id = `custom_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const entry = {
    id,
    name: (name || 'Custom Animation').trim(),
    baseShaderId: config.baseShaderId,
    shaderUniforms: structuredClone(config.shaderUniforms),
    customVars: { ...createDefaultCustomVars(), ...(config.customVars || {}) },
    blendMode: config.blendMode || 'normal',
    opacity: config.opacity ?? 1.0,
    uvTransform: structuredClone(config.uvTransform || {
      cropX: 0, cropY: 0, cropW: 1, cropH: 1, scale: 1, rotation: 0, flipX: false, flipY: false,
    }),
    feather: structuredClone(config.feather || { top: 0, bottom: 0, left: 0, right: 0 }),
    updatedAt: new Date().toISOString(),
  };
  store.custom.push(entry);
  saveAnimationStore(store);
  return entry;
}

export function overwriteCustomAnimation(targetId, name, config) {
  const store = loadAnimationStore();
  const existingIdx = store.custom.findIndex((c) => c.id === targetId);
  if (existingIdx >= 0) {
    const updated = {
      ...store.custom[existingIdx],
      name: (name || store.custom[existingIdx].name).trim(),
      baseShaderId: config.baseShaderId,
      shaderUniforms: structuredClone(config.shaderUniforms),
      customVars: { ...createDefaultCustomVars(), ...(config.customVars || {}) },
      blendMode: config.blendMode || 'normal',
      opacity: config.opacity ?? 1.0,
      uvTransform: structuredClone(config.uvTransform || store.custom[existingIdx].uvTransform),
      feather: structuredClone(config.feather || store.custom[existingIdx].feather),
      updatedAt: new Date().toISOString(),
    };
    store.custom[existingIdx] = updated;
    saveAnimationStore(store);
    return { type: 'custom', entry: updated };
  }

  // Otherwise overwrite the default parameters of a built-in animation ID
  const override = {
    baseShaderId: targetId,
    shaderUniforms: structuredClone(config.shaderUniforms),
    customVars: { ...createDefaultCustomVars(), ...(config.customVars || {}) },
    blendMode: config.blendMode || 'normal',
    opacity: config.opacity ?? 1.0,
    uvTransform: structuredClone(config.uvTransform || {
      cropX: 0, cropY: 0, cropW: 1, cropH: 1, scale: 1, rotation: 0, flipX: false, flipY: false,
    }),
    feather: structuredClone(config.feather || { top: 0, bottom: 0, left: 0, right: 0 }),
    updatedAt: new Date().toISOString(),
  };
  store.builtinOverrides[targetId] = override;
  saveAnimationStore(store);
  return { type: 'builtin', entry: override };
}

export function deleteCustomAnimation(id) {
  const store = loadAnimationStore();
  store.custom = store.custom.filter((c) => c.id !== id);
  saveAnimationStore(store);
}

export function resetBuiltinOverride(shaderId) {
  const store = loadAnimationStore();
  delete store.builtinOverrides[shaderId];
  saveAnimationStore(store);
}

export function getCustomAnimationById(id) {
  const store = loadAnimationStore();
  return store.custom.find((c) => c.id === id) || null;
}

export function getBuiltinOverride(shaderId) {
  const store = loadAnimationStore();
  return store.builtinOverrides[shaderId] || null;
}

/**
 * Apply a custom animation preset (or built-in override) onto a surface's appearance object.
 */
export function applyPresetToAppearance(appearance, preset) {
  if (!appearance || !preset) return;
  appearance.sourceType = 'shader';
  appearance.shaderId = preset.baseShaderId;
  appearance.customAnimId = preset.id || null;
  appearance.shaderUniforms = {
    ...appearance.shaderUniforms,
    ...structuredClone(preset.shaderUniforms || {}),
    customVars: { ...createDefaultCustomVars(), ...(preset.customVars || {}) },
  };
  if (preset.blendMode) appearance.blendMode = preset.blendMode;
  if (typeof preset.opacity === 'number') appearance.opacity = preset.opacity;
  if (preset.uvTransform) appearance.uvTransform = structuredClone(preset.uvTransform);
  if (preset.feather) appearance.feather = structuredClone(preset.feather);
}
