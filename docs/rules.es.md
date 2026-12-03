# Rummy – Reglamento

> Idioma: español (borrador, traducción sin revisar) · Original en alemán: [regeln.md](regeln.md) · English: [rules.en.md](rules.en.md)
> Estado: borrador v0.6 – reglas de la casa definidas por el responsable del proyecto. No son reglas «oficiales». En caso de duda, rige la versión alemana.

## 1. Material y jugadores

- De 2 a 8 jugadores, **se recomiendan de 2 a 6**.
- 2 barajas de rummy de 55 cartas = **110 cartas**: 2 × 52 cartas (tréboles, picas, corazones, diamantes; 2–10, Jota, Reina, Rey, As) + **6 comodines**.
- **Aviso a partir de 7 jugadores:** quedan muy pocas cartas en el mazo.

| Jugadores | repartidas (n × 12 + 1) | quedan en el mazo |
|---|---|---|
| 6 | 73 | 37 |
| 7 | 85 | 25 |
| 8 | 97 | 13 |

- **Orden de palos:** tréboles ♣ > picas ♠ > corazones ♥ > diamantes ♦.
  Se usa para ordenar la mano y para bajar un grupo (mismo valor), de modo que quede claro qué carta representa un comodín.

## 2. Reparto y orden de juego

- Los jugadores eligen libremente quién reparte primero (p. ej. el de más edad o el más joven); la app lo pregunta. **En multijugador** se elige al azar.
- El turno de repartir pasa **en el sentido de las agujas del reloj** en cada ronda.
- Cada jugador recibe **12 cartas**. El jugador **a la izquierda de quien reparte** recibe **13 cartas**, empieza y lo primero que hace es descartar una carta. **Este primer descarte cuenta como su primer turno.**
- Se juega **en el sentido de las agujas del reloj**.
- Las cartas restantes forman el **mazo** boca abajo; las cartas descartadas, la **pila de descartes** boca arriba.

## 3. Las 8 rondas (objetivos de ronda)

| Ronda | Objetivo | Significado |
|---|---|---|
| 1 | Escalera de 3 | una escalera de al menos 3 cartas |
| 2 | Grupo de 3 | un grupo de 3 cartas |
| 3 | 3/3 | una escalera de al menos 3 **y** un grupo de 3 |
| 4 | Escalera de 4 | una escalera de al menos 4 cartas |
| 5 | Grupo de 4 | un grupo de 4 cartas |
| 6 | 4/4 | una escalera de al menos 4 **y** un grupo de 4 |
| 7 | Escalera de 7 | una escalera de al menos 7 cartas |
| 8 | Mano | tras robar, 13 cartas: bajar 12 cartas de una vez en cualquier combinación válida y descartar la 13.ª |

Se permiten combinaciones más largas de lo exigido (la opción 9.5 puede restringirlo).
La lista de rondas se puede editar libremente con la opción 9.13.

## 4. Desarrollo de un turno

1. **Robar:** la carta superior del mazo **o** la carta superior del descarte.
   - Una carta robada del descarte no tiene por qué usarse de inmediato (opción 9.7).
   - **No se puede volver a descartar en el mismo turno**.
2. **Bajar / añadir** (opcional, ver sección 5).
3. **Descartar:** todo turno termina descartando exactamente una carta, **también al cerrar**.
   Consecuencia: siempre tienes que quedarte con una carta para descartar.

Si el mazo se acaba, se baraja la pila de descartes **excepto su carta superior** y se usa como nuevo mazo; la carta superior queda boca arriba.

**Ronda sin ganador:** cuando el mazo se acaba **por sexta vez**, la ronda termina sin que nadie haya cerrado. Todos los jugadores cuentan las cartas que les quedan (sección 8).

### 4.1 Se agota el temporizador de turno
Si se agota el temporizador (opción 9.3), la app termina el turno automáticamente:
1. Si el jugador aún no ha robado: roba del **mazo**.
2. Descarta una carta **al azar** de la mano. Cualquier carta es posible, pero con distinta probabilidad:

| Carta | Peso |
|---|---|
| carta suelta que no encaja en ninguna combinación | 4 |
| carta que forma parte de una combinación posible | 2 |
| comodín | 1 |

## 5. Bajar («bajarse») y añadir

- Durante la **primera vuelta** (el primer turno de cada jugador en una ronda) **nadie puede bajarse** (se puede desactivar con la opción 9.12).
- El **objetivo de ronda debe bajarse de una vez**.
- Después de bajarte puedes, **ya en el mismo turno** y en los siguientes, **bajar más combinaciones** y **añadir a las combinaciones de otros jugadores**, también con comodines.
- Ya en el turno en que te bajas puedes **cambiar comodines**.
- **Mano directa:** en las rondas 1–7, a partir de la segunda vuelta, puedes bajarte y cerrar en un mismo turno (ver opción 9.2).
- Las cartas bajadas o añadidas de forma válida **no se pueden recoger**.

## 6. Combinaciones

### 6.1 Escalera
- Cartas **del mismo palo** en secuencia sin huecos.
- El As puede ir **abajo** (A-2-3), **arriba** (Q-K-A) y **dando la vuelta** (K-A-2).
- La longitud **no tiene límite**. Una escalera puede superar las 13 cartas y repetirse (p. ej. … K-A-2 … K-A), lo cual es posible con 2 barajas. La opción 9.6 lo limita.

### 6.2 Grupo
- Cartas **del mismo valor**, **cada palo como máximo una vez**.
- Por tanto, un grupo de 4 contiene los cuatro palos.
- Se baja en el orden de palos ♣ ♠ ♥ ♦; un comodín ocupa la posición del palo que representa.

### 6.3 Comodines
- Un comodín puede representar cualquier carta. El jugador decide cuál al bajarlo; un comodín en el extremo de una escalera representa exactamente la carta de ese extremo (p. ej. el 4 en comodín-5-6-7).
- **Los comodines nunca pueden ir directamente uno al lado del otro**, ni en escaleras ni en grupos. Al principio o al final de una combinación sí están permitidos.
- Grupo de 3: **como máximo 1 comodín**. Grupo de 4: **como máximo 2 comodines**. Si un grupo de 3 pasa a tener 4 cartas al añadir, se aplica el límite para 4 (como máximo 2 comodines, no adyacentes).
- En las escaleras (también en la ronda 7) el número solo está limitado por la regla de no adyacencia.
- **Cambiar un comodín:** solo puede hacerlo quien **ya se haya bajado** (también en el mismo turno), y solo por **exactamente la carta que representa el comodín**, tanto en combinaciones propias como ajenas. El comodín obtenido no tiene por qué bajarse de inmediato (opción 9.4).
- Los comodines se pueden **descartar** y **recoger** del descarte (opción 9.8).

## 7. Comprobación e impugnación

- **Por defecto:** la app permite bajadas no válidas. Una jugada solo se comprueba cuando un jugador pulsa **«Impugnar»**.
- Se puede impugnar **hasta que el siguiente jugador robe una carta**. Después, la jugada se mantiene aunque no fuera válida.
- **Se impugna una jugada no válida:** la jugada se **deshace sin penalización**. El jugador **se queda con la carta que robó** y vuelve a jugar su turno.
- **Se impugna una jugada válida (impugnación errónea):** queda registrado en el historial de la partida; por defecto, sin consecuencias (opción 9.10).
- **Opción 9.9:** comprobación automática; así las bajadas no válidas son imposibles.

## 8. Puntuación

- La ronda termina en cuanto un jugador cierra.
- **Quien cierra: 0 puntos.**
- Todos los demás suman el valor de las cartas que les quedan como **puntos positivos**:

| Carta | Puntos |
|---|---|
| 2–10 | su valor |
| Jota, Reina, Rey | 10 |
| As | 11 |
| comodín | 50 |

- Tras 8 rondas gana quien tenga **menos puntos**.
- **Empate:** mismos puntos = misma posición.

### 8.1 Un jugador abandona la partida

**Al jugar en la app (local y multijugador):**
- Abandonar se considera juego desleal.
- Al final de la partida, el jugador recibe **500 puntos más que la puntuación total del peor jugador que siga en la partida**, por lo que queda en último lugar.
- El abandono se registra en la cuenta del jugador. **Más de 6 partidas online abandonadas en los últimos 3 meses** → marca visible (⚠ junto al nombre), sin más consecuencias. Solo cuenta el juego online, porque ahí el propio servidor detecta el abandono (abandono propio, 5 minutos ausente, 3 turnos perdidos); las partidas locales se registran, pero no cuentan para la marca.
- Los demás jugadores siguen jugando. Si **solo queda un jugador**, la partida termina de inmediato.
- Jugadores invitados: no se guarda nada en el servidor.

**Al anotar una partida real (marcador):**
- Botón **«El jugador ha abandonado»**.
- Sin puntos de penalización, sin registro, sin marca.
- El jugador **no aparece en la clasificación final**, ya que ha abandonado.

## 9. Reglas opcionales

Cada opción se puede activar por separado.

| N.º | Opción | Por defecto |
|---|---|---|
| 9.1 | **Rummy ladrón:** las combinaciones bajadas, también las de otros jugadores, se pueden reorganizar; se pueden separar escaleras o tomar cartas sueltas para combinaciones propias. Después, cada combinación debe seguir teniendo al menos 3 cartas consecutivas. Un comodín no se puede mover (conserva su carta), solo cambiar. Detalles más abajo. | desactivada |
| 9.2 | **Bonificación por mano directa:** si un jugador baja todo de una vez y cierra en las rondas 1–7, **las cartas que les quedan a todos los demás cuentan el doble**. No se aplica en la ronda 8. | desactivada |
| 9.3 | **Temporizador de turno:** límite de tiempo por turno, ajustable (por defecto **60 segundos**). Opcional en local, obligatorio en multijugador. Si se agota, ver 4.1. | local desactivado / online activado |
| 9.4 | Un comodín obtenido en un cambio debe bajarse en el mismo turno. | desactivada |
| 9.5 | Al bajarse, las combinaciones deben tener exactamente la longitud exigida. | desactivada |
| 9.6 | **Longitud de escalera limitada:** como máximo 13 cartas, ninguna carta repetida en una escalera. | desactivada |
| 9.7 | Una carta robada del descarte debe usarse en el mismo turno. | desactivada |
| 9.8 | Los comodines no se pueden descartar / no se pueden recoger del descarte. | desactivada |
| 9.9 | Comprobación automática de cada jugada en lugar de «Impugnar». | desactivada |
| 9.10 | Puntos de penalización por impugnación errónea (por defecto 5, ajustable), sumados a la puntuación de esa ronda. | desactivada |
| 9.11 | **Reglas especiales para la ronda 8**, cada una activable: **(a)** puntos dobles en la ronda 8; **(b)** en la ronda 8 no se puede robar del descarte; **(c)** en la ronda 8 se permite bajarse ya en la primera vuelta. | todas desactivadas |
| 9.12 | **Permitir bajarse en la primera vuelta.** | desactivada (= rige la prohibición) |
| 9.13 | **Lista de rondas editable:** define tú mismo los objetivos, el número y el orden de las rondas (variantes propias). | desactivada (= 8 rondas estándar) |
| 9.14 | **Modo práctica:** cartas abiertas y pistas para principiantes. No cuenta para las estadísticas. Detalles más abajo. | desactivada |

### 9.1 Rummy ladrón en detalle

- Solo puede reorganizar quien **ya se haya bajado** (también en el mismo turno).
- Al bajarte, el **objetivo de ronda** debe salir de **tu propia mano**; las cartas de la mesa no cuentan para ello.
- Las cartas tomadas de la mesa deben **volver a la mesa en el mismo turno**, en combinaciones nuevas o existentes. No se permite llevarlas a la mano.
- Al final del turno, **todas las combinaciones de la mesa deben ser válidas**. Una combinación también se puede **deshacer por completo** si todas sus cartas acaban en otras combinaciones.
- Ejemplos: dividir una escalera (3-4-5-6-7-8 → 3-4-5 y 6-7-8), tomar cartas de los extremos de una escalera mientras queden 3 cartas consecutivas, tomar una carta de un grupo de 4.
- Un **comodín no se mueve**: no se puede tomar de la mesa ni pasar a otra combinación, y **conserva su carta**. Se pueden reorganizar las cartas a su alrededor siempre que después siga representando la misma carta (p. ej. 5♥ 6♥ ★ 8♥ 9♥ 10♥ con ★ = 7♥ → 5♥ 6♥ ★ y 8♥ 9♥ 10♥). Solo sale de la mesa mediante un cambio (6.3).
- Las combinaciones nuevas pertenecen a quien las forma; las modificadas conservan a su propietario.
- Quien **cierre** de esta forma gana la ronda como de costumbre, siempre que le quede una carta para descartar.

### 9.14 Modo práctica en detalle

- **Cartas abiertas:** todas las manos son visibles para todos; no hace falta pasar el dispositivo boca abajo.
- **Pistas:** se marcan las combinaciones de la mano; la app indica si puedes bajarte o qué te falta todavía; las jugadas incorrectas se explican al momento (comprobación automática como en 9.9); un consejo de descarte; al añadir, se marcan las combinaciones de la mesa que encajan.
- La partida se puntúa con normalidad, pero **no cuenta para las estadísticas ni para la clasificación**, y aparece marcada como «práctica» en la lista.
