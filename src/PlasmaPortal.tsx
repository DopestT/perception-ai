import { useEffect, useRef, useState } from 'react'
import { damp } from './lib/ambient-fish-motion'

export type PlasmaMode = 'idle' | 'hover' | 'focused' | 'typing' | 'charging' | 'absorbing' | 'auth' | 'transitioning'
export type ExperienceMode = 'discover' | 'perceive' | 'search' | 'forecast'

const experienceValues: Record<ExperienceMode, number> = {
  discover: 0,
  perceive: 1,
  search: 2,
  forecast: 3,
}

export function PlasmaPortal({ mode, experienceMode, energy = 0 }: { mode: PlasmaMode; experienceMode: ExperienceMode; energy?: number }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const modeRef = useRef(mode)
  const experienceRef = useRef(experienceMode)
  const energyRef = useRef(energy)
  const [contextVersion, setContextVersion] = useState(0)
  const [contextLost, setContextLost] = useState(false)

  useEffect(() => { modeRef.current = mode }, [mode])
  useEffect(() => { experienceRef.current = experienceMode }, [experienceMode])
  useEffect(() => { energyRef.current = energy }, [energy])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    let raf = 0
    const onContextLost = (event: Event) => {
      event.preventDefault()
      setContextLost(true)
      cancelAnimationFrame(raf)
    }
    const onContextRestored = () => {
      setContextLost(false)
      setContextVersion((version) => version + 1)
    }
    canvas.addEventListener('webglcontextlost', onContextLost)
    canvas.addEventListener('webglcontextrestored', onContextRestored)

    const removeContextListeners = () => {
      canvas.removeEventListener('webglcontextlost', onContextLost)
      canvas.removeEventListener('webglcontextrestored', onContextRestored)
    }

    const gl = canvas.getContext('webgl', { antialias: false, alpha: true, premultipliedAlpha: false })
    if (!gl) {
      setContextLost(true)
      return removeContextListeners
    }
    setContextLost(false)

    const vertexSource = `
      attribute vec2 aPosition;
      void main() { gl_Position = vec4(aPosition, 0.0, 1.0); }
    `

    const fragmentSource = `
      #ifdef GL_FRAGMENT_PRECISION_HIGH
      precision highp float;
      #else
      precision mediump float;
      #endif

      uniform vec2 uResolution;
      uniform vec2 uPointer;
      uniform float uTime;
      uniform float uEnergy;
      uniform float uFocus;
      uniform float uSubmit;
      uniform float uAuth;
      uniform float uExperience;

      // PERCEPTION SINGULARITY — original, programmable liquid architecture.
      // One fragment pass: no image textures, downloaded models or provider calls.
      float hash(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y
        );
      }

      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.55;
        for (int i = 0; i < 3; i++) {
          v += a * noise(p);
          p = p * 2.12 + 12.31;
          a *= 0.51;
        }
        return v;
      }

      mat2 rotate2(float angle) {
        float s = sin(angle);
        float c = cos(angle);
        return mat2(c, -s, s, c);
      }

      vec3 palette(float energy, float side, float mode) {
        vec3 discover = mix(
          mix(vec3(.008,.46,.31), vec3(.34,1.0,.63), energy),
          mix(vec3(.58,.24,.02), vec3(1.0,.78,.22), energy), side);
        vec3 perceive = mix(
          mix(vec3(.025,.28,.80), vec3(.12,.88,1.0), energy),
          mix(vec3(.58,.035,.08), vec3(1.0,.50,.18), energy), side);
        vec3 search = mix(
          mix(vec3(.035,.12,.80), vec3(.31,.57,1.0), energy),
          mix(vec3(.01,.36,.77), vec3(.25,.98,1.0), energy), side);
        vec3 forecast = mix(
          mix(vec3(.012,.29,.39), vec3(.20,.96,.84), energy),
          mix(vec3(.46,.23,.03), vec3(1.0,.87,.37), energy), side);

        vec3 first = mix(discover, perceive, smoothstep(0.0, 1.0, mode));
        vec3 second = mix(first, search, smoothstep(1.0, 2.0, mode));
        return mix(second, forecast, smoothstep(2.0, 3.0, mode));
      }

      void main() {
        vec2 uv = (gl_FragCoord.xy - 0.5 * uResolution) / min(uResolution.x, uResolution.y);
        uv.y += .015;
        float t = uTime;
        float aspect = uResolution.x / uResolution.y;
        vec2 pointer = (uPointer - .5) * vec2(aspect, 1.0);
        float pointerDistance = length(uv - pointer);
        float influence = exp(-5.2 * pointerDistance);
        float energy = clamp(uEnergy + uFocus * .20 + uSubmit * .52, 0.0, 1.0);

        // A moving point distorts the skin as though it were a real fluid.
        // It never suggests a hidden model is thinking or verifying anything.
        vec2 delta = uv - pointer;
        float curl = influence * (.07 + uFocus * .035);
        vec2 attract = vec2(-delta.y, delta.x) * curl;
        vec2 p = uv + attract;
        float radiusPulse = 1.0 + .021 * sin(t * .24) + energy * .036;
        // The complete silhouette must fit on a wide screen. A barely visible
        // giant texture would defeat the purpose of a monumental focal object.
        vec2 form = p / (.46 * radiusPulse);
        float r = length(form);
        float theta = atan(form.y, form.x);
        float depth = sqrt(max(0.0, 1.0 - min(1.0, r * r)));

        // Distinct slowly transforming acts. There are no rapid flash cuts:
        // an abyssal lens -> radiant threads -> iridescent corona -> lens.
        float act = .5 + .5 * sin(t * .13 - .65);
        float reveal = smoothstep(.19, .83, act);
        vec2 flow = rotate2(.10 * sin(t * .15)) * form;
        float n1 = fbm(flow * 3.25 + vec2(t * .065, -t * .045));
        float n2 = fbm(rotate2(.68) * flow * 6.2 + vec2(-t * .072, t * .085));
        float weather = (n1 - .48) * .095 + (n2 - .48) * .035;
        float edge = r - (1.0 + weather * (0.65 + reveal * .5));
        float body = 1.0 - smoothstep(-.035, .045, edge);
        // Signed edge at r ~= 1.0: sculpted bright terminator and glass lens.
        float rim = exp(-30.0 * abs(edge));
        float fineRim = exp(-105.0 * abs(edge - .012));

        float swirl = theta * 19.0 + 8.0 * n1 - 6.0 * n2 + t * .25;
        float luminousVeins = pow(.5 + .5 * sin(swirl), 7.0);
        luminousVeins *= (.5 + n2 * .7) * (.3 + .7 * depth) * reveal;
        float latitude = sin(form.y * 35.0 + theta * 4.2 + n1 * 8.0 - t * .35);
        float filament = pow(.5 + .5 * latitude, 13.0) * (1.0 - smoothstep(.65, 1.04, r));
        float marble = smoothstep(.39, .83, n1 * .7 + n2 * .52 + .12 * sin(swirl * .31));
        float colorSide = smoothstep(-.45, .56, form.x + (n1 - .5) * .55);
        vec3 material = palette(clamp(.42 + .55 * marble + energy * .2, 0.0, 1.0), colorSide, uExperience);

        // Lighting uses a pseudo-3D surface normal. Glints rotate slowly
        // across the body, creating the scale of a programmable object.
        vec3 normal = normalize(vec3(form * .87, max(depth, .012)));
        vec3 lightDir = normalize(vec3(.35 * cos(t * .10), .56, .79));
        float diffuse = clamp(dot(normal, lightDir), 0.0, 1.0);
        float fresnel = pow(1.0 - depth, 3.6);
        float specular = pow(max(dot(reflect(-lightDir, normal), vec3(0.0, 0.0, 1.0)), 0.0), 30.0);

        // Liquid iris: interior quiet space for the real search controls,
        // while the animated material remains fully dimensional at its edges.
        float iris = 1.0 - smoothstep(.06, .78, r);
        float innerLens = exp(-7.0 * r * r);
        float darkCore = .14 + .86 * smoothstep(.10, .77, r);
        vec3 surface = material * (.30 + .57 * diffuse + .38 * fresnel);
        surface += material * (luminousVeins * .63 + filament * .22 + specular * .37);
        surface += mix(vec3(.025,.06,.10), material, .24) * innerLens * .21;
        surface *= darkCore;
        float irisRadius = .52 + .028 * sin(t * .17);
        float irisTrace = exp(-82.0 * abs(r - irisRadius));
        float crystalline = pow(.5 + .5 * sin(theta * 23.0 - t * .46 + n2 * 6.0), 14.0)
                         * smoothstep(.45, .76, r) * (1.0 - smoothstep(.90, 1.0, r));
        surface += vec3(.37,.82,1.0) * (fineRim * .33 + irisTrace * (.05 + reveal * .29));
        surface += vec3(1.0,.42,.20) * crystalline * reveal * .11;

        // Two independently tilted rings make the core feel architectural,
        // not like a flat stock gradient. Rear arcs are visually occluded.
        vec2 orbit1 = rotate2(.27) * uv;
        vec2 orbit2 = rotate2(-.39) * uv;
        float orbitA = abs(length(orbit1 / vec2(.65, .31)) - 1.0);
        float orbitB = abs(length(orbit2 / vec2(.64, .36)) - 1.0);
        float backMask = mix(1.0, .16, body * smoothstep(.05, .28, uv.y));
        float orbitalGlow = (exp(-155.0 * orbitA) * (.32 + .27 * sin(theta * 8.0 - t * .35))
                           + exp(-135.0 * orbitB) * (.22 + .17 * cos(theta * 5.0 + t * .26)))
                           * backMask;
        float atmosphere = exp(-8.0 * abs(edge)) * (.19 + .18 * reveal);
        float starDust = pow(noise(uv * 170.0), 23.0) * .13;
        starDust *= (1.0 - smoothstep(.55, 1.65, length(uv)));

        // Sculpted highlights and slow phase shift are decorative; no
        // backend status, unverified search result, or false signal implied.
        vec3 outerColor = palette(.89, .5 + .5 * sin(theta * 2.0 + t * .08), uExperience);
        vec3 color = surface * body;
        color += outerColor * (rim * (.43 + .33 * reveal) + atmosphere + orbitalGlow);
        color += vec3(.70,.90,1.0) * (specular * .17 * body + starDust);
        float alpha = clamp(
          body * (.48 + .40 * diffuse + .14 * fresnel) * (1.0 - iris * .43)
          + rim * .78 + atmosphere + orbitalGlow * .73 + starDust, 0.0, .97);
        alpha *= mix(1.0, .53, uAuth);
        gl_FragColor = vec4(max(color, vec3(0.0)), alpha);
      }
    `

    const compile = (type: number, source: string) => {
      const shader = gl.createShader(type)
      if (!shader) return null
      gl.shaderSource(shader, source)
      gl.compileShader(shader)
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        console.warn('Perception plasma shader compile failed', gl.getShaderInfoLog(shader))
        gl.deleteShader(shader)
        return null
      }
      return shader
    }

    const vertex = compile(gl.VERTEX_SHADER, vertexSource)
    const fragment = compile(gl.FRAGMENT_SHADER, fragmentSource)
    if (!vertex || !fragment) {
      setContextLost(true)
      return removeContextListeners
    }

    const program = gl.createProgram()
    if (!program) {
      setContextLost(true)
      return removeContextListeners
    }
    gl.attachShader(program, vertex)
    gl.attachShader(program, fragment)
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      setContextLost(true)
      gl.deleteProgram(program)
      gl.deleteShader(vertex)
      gl.deleteShader(fragment)
      return removeContextListeners
    }
    gl.useProgram(program)

    const buffer = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW)
    const position = gl.getAttribLocation(program, 'aPosition')
    gl.enableVertexAttribArray(position)
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0)

    const resolution = gl.getUniformLocation(program, 'uResolution')
    const pointerUniform = gl.getUniformLocation(program, 'uPointer')
    const timeUniform = gl.getUniformLocation(program, 'uTime')
    const energyUniform = gl.getUniformLocation(program, 'uEnergy')
    const focusUniform = gl.getUniformLocation(program, 'uFocus')
    const submitUniform = gl.getUniformLocation(program, 'uSubmit')
    const authUniform = gl.getUniformLocation(program, 'uAuth')
    const experienceUniform = gl.getUniformLocation(program, 'uExperience')

    let lastFrame = performance.now()
    const sceneStart = lastFrame
    let lastPaint = 0
    let reducedSnapshot = ''
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const constrained = window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 720
    const minFrameInterval = constrained ? 1000 / 30 : 1000 / 45
    let px = 0.5
    let py = 0.5
    let tx = 0.5
    let ty = 0.5
    let smoothEnergy = 0
    let smoothFocus = 0
    let smoothSubmit = 0
    let smoothAuth = 0
    let smoothExperience = experienceValues[experienceRef.current]
    let visible = document.visibilityState === 'visible'

    const onPointer = (event: PointerEvent) => {
      tx = event.clientX / Math.max(window.innerWidth, 1)
      ty = 1 - event.clientY / Math.max(window.innerHeight, 1)
    }
    const onVisibility = () => { visible = document.visibilityState === 'visible' }
    window.addEventListener('pointermove', onPointer, { passive: true })
    document.addEventListener('visibilitychange', onVisibility)

    const resize = () => {
      const rect = canvas.getBoundingClientRect()
      // Large volumetric shader needs a deliberate mobile GPU pixel budget.
      const dpr = Math.min(window.devicePixelRatio || 1, constrained ? 1.0 : 1.35)
      const width = Math.max(1, Math.floor(rect.width * dpr))
      const height = Math.max(1, Math.floor(rect.height * dpr))
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width
        canvas.height = height
        gl.viewport(0, 0, width, height)
      }
    }

    const render = (now: number) => {
      raf = requestAnimationFrame(render)
      if (!visible || gl.isContextLost()) return
      if (!reducedMotion && now - lastPaint < minFrameInterval) return
      // Accessible static mode must still update when the visitor changes
      // DISCOVER/SEARCH/PERCEIVE/FORECAST or explicitly starts WATCH THE CORE.
      const snapshot = `${modeRef.current}:${experienceRef.current}:${Math.round(energyRef.current * 100)}`
      if (reducedMotion && lastPaint > 0 && snapshot === reducedSnapshot) return
      reducedSnapshot = snapshot
      resize()
      const dt = Math.min((now - lastFrame) / 1000, 0.05)
      lastFrame = now
      lastPaint = now
      px = damp(px, tx, dt, 2.4)
      py = damp(py, ty, dt, 2.4)

      const currentMode = modeRef.current
      const targetFocus = currentMode === 'focused' || currentMode === 'typing' ? 1 : 0
      const targetSubmit = currentMode === 'charging' ? 0.58 : currentMode === 'absorbing' || currentMode === 'transitioning' ? 1 : 0
      const targetAuth = currentMode === 'auth' ? 1 : 0
      const targetExperience = experienceValues[experienceRef.current]
      smoothEnergy = damp(smoothEnergy, energyRef.current, dt, 5.0)
      smoothFocus = damp(smoothFocus, targetFocus, dt, 4.3)
      smoothSubmit = damp(smoothSubmit, targetSubmit, dt, 3.35)
      smoothAuth = damp(smoothAuth, targetAuth, dt, 3.7)
      smoothExperience = reducedMotion ? targetExperience : damp(smoothExperience, targetExperience, dt, 3.35)

      gl.uniform2f(resolution, canvas.width, canvas.height)
      gl.uniform2f(pointerUniform, px, py)
      // Elapsed-from-mount time avoids the mediump precision wobble seen
      // on some mobile WebGL implementations with long uptime clocks.
      gl.uniform1f(timeUniform, reducedMotion ? 0.0 : (now - sceneStart) / 1000)
      gl.uniform1f(energyUniform, reducedMotion ? 0.06 : smoothEnergy)
      gl.uniform1f(focusUniform, reducedMotion ? 0.0 : smoothFocus)
      gl.uniform1f(submitUniform, reducedMotion ? 0.0 : smoothSubmit)
      gl.uniform1f(authUniform, smoothAuth)
      gl.uniform1f(experienceUniform, smoothExperience)
      gl.drawArrays(gl.TRIANGLES, 0, 6)
    }

    raf = requestAnimationFrame(render)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('pointermove', onPointer)
      document.removeEventListener('visibilitychange', onVisibility)
      removeContextListeners()
      if (!gl.isContextLost()) {
        gl.deleteBuffer(buffer)
        gl.deleteProgram(program)
        gl.deleteShader(vertex)
        gl.deleteShader(fragment)
      }
    }
  }, [contextVersion])

  return <canvas ref={canvasRef} className={contextLost ? 'plasma-canvas plasma-canvas--lost' : 'plasma-canvas'} aria-hidden="true" />
}
