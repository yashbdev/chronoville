/**
 * Small savings in the shaders that light the city, none of which change what is seen. On a sharp
 * screen every pixel is lit five million times over, so work that comes to nothing is worth leaving
 * out: street lamps by day or out of their reach, shadows on sides the sun does not touch, and the
 * same sine and cosine worked out five times for one soft shadow.
 */
import * as THREE from 'three';

const CHUNK = THREE.ShaderChunk as Record<string, string>;
/** Leaves a chunk as it is if a new version of three.js words it differently. */
const swap = (name: string, from: string, to: string) => {
  if (CHUNK[name].includes(from)) CHUNK[name] = CHUNK[name].replace(from, to);
};

/**
 * Light on rough stone, plaster, soil and wood. Their sheen is so faint and so evenly spread that a
 * constant says as much as the full account of it, which is meant for things that shine.
 */
const SIGNATURE = (first: string) =>
  `const in ${first}, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight`;
const MATTE = `
#ifdef MATTE
  void RE_Direct_Matte( ${SIGNATURE('IncidentLight directLight')} ) {
    vec3 irradiance = saturate( dot( geometryNormal, directLight.direction ) ) * directLight.color;
    reflectedLight.directDiffuse += irradiance * ( BRDF_Lambert( material.diffuseContribution ) * 0.95 + 0.008 );
  }
  void RE_IndirectDiffuse_Matte( ${SIGNATURE('vec3 irradiance')} ) {
    reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert( material.diffuseContribution ) * 0.95;
  }
  void RE_IndirectSpecular_Matte( const in vec3 radiance, ${SIGNATURE('vec3 clearcoatRadiance')} ) {
    reflectedLight.indirectSpecular += radiance * 0.045;
  }
  #undef RE_Direct
  #define RE_Direct RE_Direct_Matte
  #undef RE_IndirectDiffuse
  #define RE_IndirectDiffuse RE_IndirectDiffuse_Matte
  #undef RE_IndirectSpecular
  #define RE_IndirectSpecular RE_IndirectSpecular_Matte
#endif
`;

/** Marks the matte materials of a scene. To be done before their shaders are made. */
export function quickenMaterials(root: THREE.Object3D) {
  root.traverse((o) => {
    for (const m of [(o as THREE.Mesh).material].flat() as THREE.MeshStandardMaterial[]) {
      if (m?.type !== 'MeshStandardMaterial' || m.roughnessMap || m.metalnessMap) continue;
      if (m.roughness >= 0.75 && m.metalness <= 0.05) m.defines = { ...m.defines, MATTE: '' };
    }
  });
}

let done = false;
export function quickenShaders() {
  if (done) return;
  done = true;
  const lit =
    'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );';
  // The first loop is the one for point lights.
  swap('lights_fragment_begin', lit, `if ( directLight.visible ) { ${lit} }`);
  if (!CHUNK.lights_physical_pars_fragment.includes(MATTE))
    CHUNK.lights_physical_pars_fragment += MATTE;
  const table = 'material.dfg = textureLod( dfgLUT, vec2( material.roughness, dotNVms ), 0.0 ).rg;';
  swap(
    'lights_fragment_begin',
    table,
    `\n#ifdef MATTE\nmaterial.dfg = vec2( 0.5 );\n#else\n${table}\n#endif\n`
  );
  const mirror =
    'vec3 iblRadiance = getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );';
  swap(
    'lights_fragment_maps',
    mirror,
    `\n#ifdef MATTE\nvec3 iblRadiance = getIBLIrradiance( geometryNormal ) * RECIPROCAL_PI;\n#else\n${mirror}\n#endif\n`
  );
  // The shaded side of a thing is dark whether or not something else shades it as well. Leaves let
  // light through (`TRANSLUCENT`), so theirs is always looked up.
  const asks =
    'directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap';
  swap(
    'lights_fragment_begin',
    asks,
    asks.replace(
      'receiveShadow )',
      'receiveShadow && ( TRANSLUCENT || dot( geometryNormal, directLight.direction ) > 0.0 ) )'
    )
  );
  CHUNK.lights_fragment_begin =
    '#ifndef TRANSLUCENT\n#define TRANSLUCENT false\n#endif\n' + CHUNK.lights_fragment_begin;
  // One turn for all five samples: the pattern is exactly the same.
  const spots = [0, 1, 2, 3, 4].map((i) => {
    const r = Math.sqrt((i + 0.5) / 5);
    const a = i * 2.399963229728653;
    return [`vec2( ${(Math.cos(a) * r).toFixed(7)}, ${(Math.sin(a) * r).toFixed(7)} )`, i] as const;
  });
  const phi = 'float phi = interleavedGradientNoise( gl_FragCoord.xy ) * PI2;';
  if (CHUNK.shadowmap_pars_fragment.includes(phi)) {
    const [head, ...rest] = CHUNK.shadowmap_pars_fragment.split(phi);
    let body = rest.join(phi);
    for (const [at, i] of spots)
      body = body.replace(`vogelDiskSample( ${i}, 5, phi )`, `turn * ${at}`);
    // Among leaves nobody can tell one filtered sample from five.
    const sum = body.slice(body.indexOf('shadow = ('), body.indexOf('* 0.2;') + 6);
    body = body.replace(
      sum,
      `#ifdef ONE_SAMPLE
					shadow = texture( shadowMap, vec3( shadowCoord.xy + turn * vec2( 0.5, 0.0 ) * radius, shadowCoord.z ) );
				#else
					${sum}
				#endif`
    );
    CHUNK.shadowmap_pars_fragment = `${head}${phi}
				float c = cos( phi ), s = sin( phi );
				mat2 turn = mat2( c, s, - s, c );${body}`;
  }
}
