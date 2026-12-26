# Texas Hold'em vs Bots

Un póker pequeño para la barra de Omarchy: tú contra tres bots, cada uno con su personalidad. Sin dinero real, sin internet y sin cuentas.

[Read me in English](README.md)

![Mesa de póker](docs/table.png)

## Instalar

```bash
omarchy plugin add https://github.com/PabloEArangoM/omarchy-texas-holdem.git --enable
```

Si el ícono de cartas no aparece en la barra:

```bash
omarchy bar put io.github.pabloearangom.poker --section right
```

Probado en Omarchy 4.6. No tiene más dependencias.

## Jugar

Haz clic en el ícono de cartas, elige con cuánto dinero empiezas y pulsa **Jugar** (**Play** en inglés).

| Tecla | Acción |
|---|---|
| `F` | Retirarse |
| `C` | Pasar o igualar |
| `R` | Apostar o subir la cantidad elegida |
| `←` `→` | Cambiar la cantidad |
| `J` | Ver todas las jugadas, de la mejor a la peor, con la tuya resaltada |
| `Enter` | Siguiente mano, o recargar si te quedaste sin dinero |

- Arriba ves tu saldo y cuánto has ganado o perdido. Las recargas cuentan como pérdida.
- Los bots tienen dinero ilimitado.
- La partida no se guarda: al cerrar la ventana se borra.

## Idioma

El juego empieza en **inglés**. La primera pantalla ofrece también **español, portugués, francés y alemán**, y recuerda lo que elijas. También se puede cambiar desde la terminal:

```bash
omarchy bar set io.github.pabloearangom.poker language es   # en, es, pt, fr, de
```

El idioma es lo único que guarda el plugin, en su propia entrada de `~/.config/omarchy/shell.json`.

## Cómo piensan los bots

En cada turno, el bot reparte 150 finales al azar para estimar su probabilidad de ganar, usando **solo sus cartas y las de la mesa**. Nunca mira las tuyas. Después decide según su personalidad:

| Bot | Estilo | Apuesta con pareja / doble pareja / trío o mejor | Faroles |
|---|---|---|---|
| Prudencia | Prudente | 30 % / 60 % / 80 % | 4 % |
| Dinamita | Agresivo | 65 % / 85 % / 95 % | 20 % |
| Ramiro | Equilibrado | 45 % / 75 % / 90 % | 10 % |

- Esas probabilidades valen después de las tres primeras cartas de la mesa, si nadie ha subido y el bot tiene más opciones de ganar que la media. Bajan cuando alguien ya subió. Una probabilidad de ganar muy alta también puede hacerlo apostar por sí sola.
- Una jugada que está entera en la mesa no cuenta, porque la tienen todos.
- Con mejor jugada apuestan más, y los faroles copian esos tamaños: la cantidad por sí sola no delata el farol.
- De vez en cuando apuestan bastante más que el bote para asustar.

### Ajustar las probabilidades

Todo está en `PROFILES`, al principio de [`poker.js`](poker.js):

| Ajuste | Qué significa | Prudencia | Dinamita | Ramiro |
|---|---|---|---|---|
| `edgePre` | Ventaja para subir antes de las cartas de la mesa. Menor = sube más | 0.20 | 0.10 | 0.15 |
| `edgePost` | Lo mismo, después de ellas | 0.52 | 0.32 | 0.42 |
| `limp` | Ventaja para pagar la ciega. Menor = juega más manos | -0.03 | -0.12 | -0.09 |
| `margin` | Cautela extra al igualar una apuesta. Menor = se retira menos | 0 | -0.12 | -0.08 |
| `press` | Probabilidad de apostar con nada / pareja / doble pareja / mejor | 0, 0.3, 0.6, 0.8 | 0, 0.65, 0.85, 0.95 | 0, 0.45, 0.75, 0.9 |
| `bluff` | Probabilidad de apostar sin nada | 0.04 | 0.20 | 0.10 |
| `size` | Multiplica todas sus apuestas | 0.8 | 1.2 | 1.0 |

`MAX_BOT_RAISES` limita cuántas subidas puede haber en una ronda antes de que los bots dejen de subir, y `SIMULATIONS` cuántos finales imaginan. Después de editar, reinicia el shell (`omarchy restart shell`).

Los valores actuales salieron de jugar y medir 4.000 manos simuladas por versión, con un jugador que siempre iguala:

| Versión | Dos o tres bots ven las primeras cartas | Dos o tres llegan al final | Apuestas fuertes de bots por mano |
|---|---|---|---|
| Primera | 50 % | 28 % | sin medir |
| Se retiran menos | 97 % | 80 % | 0,4 |
| Apuestan sus jugadas (actual) | 95 % | 63 % | 1,3 |

Igualar siempre pierde dinero. Un jugador simulado que se retira con cartas malas y apuesta con las buenas termina ganando, así que se les puede ganar.

## Reglas

Texas Hold'em sin límite. La ciega grande es el 1 % de tu dinero inicial y la pequeña, la mitad. Los botes laterales, los empates y la subida mínima siguen las reglas habituales.

## Pruebas

```bash
node --test tests/poker.test.mjs
```

## Quitar

```bash
omarchy plugin remove io.github.pabloearangom.poker
```

## Licencia

[MIT](LICENSE)
