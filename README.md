# Cabo Beach · Tarjeta de temporada

Tarjetas de licuados: se pagan por adelantado y se van quemando en la barra.

| Página | Para quién |
| --- | --- |
| https://cabo-beach.github.io/#CODIGO | El cliente: su tarjeta con el QR, se actualiza sola. |
| https://cabo-beach.github.io/c/#CODIGO | Adonde lleva el QR: el empleado toca “Quemar 1 licuado”. |
| https://cabo-beach.github.io/caja/ | Vender tarjetas, buscar clientes y (con el PIN del dueño) ver la caja. |
| https://cabo-beach.github.io/servidor/ | Guía para instalar el servidor (una sola vez). |

Los datos viven en una planilla de Google del dueño (no en este repo), detrás de
un Apps Script (`servidor/Code.gs`) que pide PIN de equipo o de dueño para todo
lo que no sea ver la propia tarjeta. `config.js` dice dónde está ese servidor.
