// All UI and in-world text lives here (Costa Rican Spanish).
export const es = {
  loading: "Cargando el centro comercial…",
  loadError: "No se pudo cargar el centro comercial. Revise su conexión y recargue la página.",
  reload: "Recargar",
  clickToPlay: "Clic para jugar",
  tapToPlay: "Toca para jugar",
  touchControls: "Palanca izquierda: caminar (hasta el borde, correr) · arrastra a la derecha: mirar · «Linterna» y «Usar»: botones a la derecha · ❚❚: pausar",
  portrait: "Gira el teléfono para jugar",
  touch: {
    flashlight: "Linterna",
    interact: "Usar",
    exit: "Salir",
    prev: "◀",
    next: "▶",
    // The touch versions of the tips, prompts and monitor help below (same keys).
    tips: { move: "Palanca izquierda para caminar · Arrastra a la derecha para mirar · Palanca hasta el borde para correr", flashlight: "Toca «Linterna» para la linterna" },
    prompts: { interact: "Toca «Usar» para interactuar", hide: "Toca «Usar» para esconderte", leave: "Toca «Usar» para salir", read: "Toca «Usar» para leer", close: "Toca «Usar» para cerrar", monitor: "Toca «Usar» para ver las cámaras", call: "Toca «Usar» para llamar el ascensor", panel: "Toca «Usar» para ver los botones", take: "Toca «Usar» para tomar la llave" },
    monitorHelp: "◀ ▶: cambiar de cámara · «Salir»: salir",
  },
  controls: "WASD para moverse, Shift para correr, F para la linterna, E para interactuar, ratón para mirar, Esc para pausar",
  debugFloors: "1, 2, 3: saltar de piso (provisional)",
  debugDoors: "O: forzar la puerta más cercana, K: azotarla (provisional)",
  debugSanity: "Z / X: bajar / subir la cordura (provisional)",
  prompts: { interact: "Presiona E para interactuar", hide: "Presiona E para esconderte", leave: "Presiona E para salir", read: "Presiona E para leer", close: "Presiona E para cerrar", monitor: "Presiona E para ver las cámaras", call: "Presiona E para llamar el ascensor", panel: "Presiona E para ver los botones", take: "Presiona E para tomar la llave" },
  // Controls hints after the guard's opening: the movement ones once he has spoken, the flashlight one once he is gone.
  tips: { move: "WASD para moverse · Ratón para mirar · Shift para correr", flashlight: "F para linterna" },
  doorLocked: "No cede",
  // The security office's door on floor 3 and its key, hung at a garage's booth (DRAFT WORDS for Augusto to review).
  doorKeyLocked: "Cerrada con llave.",
  keyTaken: "Tiene la llave de la oficina de seguridad.",
  keyTurn: "La llave entra.",
  hookEmpty: "El gancho está vacío.",
  // The elevators: a dead button (the 4, the S, a car docked in the office level or the garage), and the alarm nobody answers.
  elevatorDead: "No responde",
  elevatorAlarm: "Suena la alarma. Nadie contesta.",
  // The car's button panel on screen (E inside a car): the buttons' names for screen readers, and how to close it.
  elevatorPanel: {
    title: "Ascensor",
    buttons: { "1": "Piso 1", "2": "Piso 2", "3": "Piso 3", "4": "Piso 4", S: "Sótano", open: "Abrir puertas", close: "Cerrar puertas", alarm: "Alarma" },
    help: "Clic en un botón · E o Esc para cerrar",
    helpTouch: "Toca un botón · fuera del panel para cerrar",
  },
  checkpoint: "Punto de control",
  // The guard's opening (he is a real, ordinary worker). Genre neutral: usted and "le", never lo/la or señor/señora. Words for Augusto to review.
  guardOpening: ["Disculpe, ya cerramos.", "El mall cerró hace rato; no puede estar aquí.", "Voy a hacer mi ronda, Mejor que ya no le encuentre aquí."],
  // The girl in white calling for her parents (words for Augusto to review).
  girlCalls: ["¿Mami?", "¿Papi? ¿Dónde estás?", "Mami, tengo miedo...", "No me dejen sola...", "¿Mami? ¿Me oyes?"],
  rampArrive: "Otro nivel. Lejos, por una puerta, entra luz.",
  debugGarage: "P: entrar o salir del parqueo (provisional); ?garageseed=random cambia el parqueo; ?area=ramp entra por una rampa",
  // The notes. DRAFT WORDS for Augusto to rewrite: they follow the content guidelines (a fictional mall, no real names or
  // crimes) and hint each exit's rule. Keyed by the ids in src/engine/notes.ts.
  notes: {
    cierre: { title: "Aviso a los visitantes", body: ["Por disposición de la administración, el centro comercial cierra hoy a las 6:00 p. m.", "Se ruega a los visitantes dirigirse a la salida principal con calma.", "Gracias por su comprensión."] },
    ronda: { title: "Hoja de ronda", body: ["TURNO DE NOCHE. Ronda del guarda:", "8:00 Comidas. 8:30 Atrio. 9:00 Escalera del parqueo.", "(A lápiz) El orden cambió otra vez. Yo no lo cambié."] },
    obra: { title: "Cuaderno de obra", body: ["Aquí todo era cafetal. Lo arrancaron en una semana.", "Empezamos a colar sin los permisos. El ingeniero dijo que eso se arreglaba después.", "Los cimientos van más hondos de lo que dice el plano."] },
    peon: { title: "Nota a lápiz", body: ["El día del colado, un peón se quedó abajo.", "Nadie lo dijo en voz alta. El concreto tampoco.", "Desde entonces el edificio no se queda quieto."] },
    parqueo: { title: "Recado", body: ["La llave de la oficina de seguridad no está en el cajetín. Apareció colgada en la caseta del parqueo.", "Yo no la puse ahí. Nadie baja a esa caseta.", "No se queden mirando los letreros: esos números no son de aquí."] },
    puerta: { title: "Papel doblado", body: ["Al fondo del pasillo largo se ve la luz de la calle, en la puerta grande.", "No le quite los ojos de encima. Lo que uno no mira, el edificio lo cambia.", "Si se voltea, aunque sea un segundo, se cierra, y hay que volver a empezar de lejos."] },
    servicio: { title: "Nota de mantenimiento", body: ["Los pasillos grises abren en orden, uno detrás del otro.", "No fuercen ninguno. Esperen a que el edificio los deje pasar.", "La última puerta no se toca."] },
    miradas: { title: "Mensaje en una servilleta", body: ["Si alguien se queda mirando, mírelo de frente.", "Mientras usted lo ve, no se mueve.", "Nunca le dé la espalda para ver si lo siguen."] },
    sombra: {
      title: "Bitácora del guarda",
      body: [
        "Turno de noche. Otra vez la sombra en las cámaras. Camina sola por los pasillos.",
        "No hace ruido de pasos. Se le oye respirar, lento, como si le costara.",
        "Ve la luz desde lejos. Si está cerca, apague la linterna y no corra.",
        "Escóndase debajo de una mesa o detrás de un mostrador, y espere a que se vaya.",
        "Las otras cosas de aquí solo asustan. Esta no.",
      ],
    },
    // On the floor of the cleaning storeroom beside the SE bathrooms (floor 1): legend 7, the food court's night noises.
    limpieza: {
      title: "Bitácora de aseo, turno de noche",
      body: [
        "Lunes. Dejé las sillas de Comidas arriba de las mesas. Volví del baño y estaban todas abajo, en fila.",
        "Martes. Se cayeron las bandejas de la soda del fondo, una por una. No había nadie.",
        "Jueves. Pasos detrás de mí mientras trapeaba. Si me detenía, se detenían.",
        "Siempre pasa cuando uno está de espaldas. Si uno se queda viendo, no se mueve nada.",
        "El guarda dice que es el edificio acomodándose. Yo ya no subo a Comidas después de las diez.",
      ],
    },
    // Taped inside the cinema's food stand, read the first time the player hides behind the counter (HIDE_NOTES).
    dulceria: {
      title: "Memo pegado adentro de la dulcería",
      body: [
        "AL PERSONAL DE CIERRE (léanlo, no es broma):",
        "Si después de la última función ven a una chiquita vestida de blanco, llorando y buscando a los papás, NO LA VEAN.",
        "No se le acerquen ni le hablen de frente. Hagan como que no está, terminen y váyanse.",
        "Si no los deja en paz, díganle sin voltear a verla que los papás ya se fueron. Dicen que así se va.",
        "Y si la vieron, no se queden quietos. Sigan caminando.",
        "— La jefa de turno",
      ],
    },
  } as Record<string, { title: string; body: string[] }>,
  radioBehind: "(radio) ...mire atrás... mire atrás...",
  monitorHelp: "← → o A D: cambiar de cámara · E o Esc: salir",
  // The guard when he finds the player, and the ending. DRAFT WORDS for Augusto to review.
  guardMeet: ["¡Ahí está! Qué susto, ya me tenía preocupado.", "Usted no debería estar aquí a esta hora. Venga, yo lo saco.", "Sígame y no se me quede atrás."],
  // He sees none of what the mall shows the player on the way out: only someone who keeps stopping. Calm, a bit impatient.
  guardWaiting: ["¿Viene? No me gusta quedarme quieto aquí.", "¿Qué le pasa? Sígame, es por aquí.", "No se me quede atrás.", "Calma, aquí no hay nadie más. Venga.", "Ya casi llegamos, no se detenga."],
  guardArrived: "Ya llegamos. Salga, y no vuelva de noche.",
  // The endings. DRAFT WORDS for Augusto to review.
  endings: {
    guard: { title: "El centro comercial te deja ir.", text: "Esta vez." },
    main: { title: "Las puertas se abren.", text: "Nunca le quitaste los ojos de encima." },
  },
  restart: "Volver a empezar",
  debugGuard: "B: llamar al guarda de la ronda (provisional); ?rounds=now lo hace volver ya",
  caught: "Algo te alcanzó",
  debugFaint: "G: desmayarse ahora (provisional)",
  debugShadow: "H: llamar a la sombra (provisional); ?shadow=off la desactiva",
  saveGame: "Guardar partida",
  loadGame: "Cargar partida",
  loadCheckpoint: "Volver al último punto de control (provisional)",
  saved: "Partida guardada",
  savedSession: "Guardada solo para esta visita (el navegador bloquea el almacenamiento)",
  saveBlocked: "No se puede guardar ahora",
  noSave: "No hay partida guardada",
  loaded: "Partida cargada",
  savedAt: "Guardada",
  floor: "Piso",
  flashlight: "Linterna",
  stamina: "Aguante",
  sanity: "Cordura",
  paused: "Pausa",
  resume: "Continuar",
  quality: "Calidad gráfica",
  qualityLowered: "El juego iba lento: calidad gráfica bajada a",
  qualityLevels: { low: "Baja", medium: "Media", high: "Alta" },
  sensitivity: "Sensibilidad del ratón",
  cameraMotion: "Movimiento de cámara",
  on: "Sí",
  off: "No",
} as const;
