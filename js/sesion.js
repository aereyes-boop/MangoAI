
import './gestion.js';
import './analitica.js';
import './administracion.js';
import './cultivos.js';
import './registros.js';

import {
    auth,
    ready,
    perfilAdministrador
} from './firebase-config.js';

import {
    onAuthStateChanged,
    signOut
} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js';

const app = document.getElementById('appPrivada');
const status = document.getElementById('estadoSesion');
const logout = document.getElementById('cerrarSesion');

let generation = 0;
let loaded = false;

// BLOQUEAR ACCESO DURANTE LA VALIDACION

function lock(text) {
    app.hidden = true;
    status.hidden = false;
    status.textContent = text;
}

// CERRAR SESION

async function leave() {
    lock('Cerrando sesión…');

    try {
        await signOut(auth);
        location.replace('login.html');

    } catch {
        status.textContent =
            'No se pudo cerrar la sesión. Revisa Internet y vuelve a intentarlo. ';

        const retry = document.createElement('button');
        retry.textContent = 'Reintentar cierre';
        retry.onclick = leave;

        status.append(retry);
    }
}

logout.onclick = leave;

// VALIDAR SESION DE FIREBASE

try {

    await ready;

    onAuthStateChanged(auth, async user => {

        const current = ++generation;

        lock('Verificando sesión de MangoAI…');

        if (!user) {
            location.replace('login.html');
            return;
        }

        try {

            // VERIFICAR PERFIL DEL ADMINISTRADOR

            const perfil = await perfilAdministrador(user);

            if (
                current !== generation ||
                auth.currentUser?.uid !== user.uid
            ) {
                return;
            }

            document.getElementById('usuarioNombre').textContent =
                perfil.nombre;

            document.getElementById('usuarioRol').textContent =
                perfil.rol;

            // CARGAR MODULO DE INTELIGENCIA ARTIFICIAL

            if (!loaded) {

                await new Promise((resolve, reject) => {

                    const script = document.createElement('script');

                    script.src = 'js/diagnostico.js';
                    script.onload = resolve;
                    script.onerror = reject;

                    document.body.append(script);

                });

                loaded = true;
            }

            // COMPROBAR QUE LA SESION CONTINUE ACTIVA

            if (
                current !== generation ||
                auth.currentUser?.uid !== user.uid
            ) {
                return;
            }

            // MOSTRAR SISTEMA

            status.hidden = true;
            app.hidden = false;

            // ABRIR DASHBOARD COMO PANTALLA PRINCIPAL

            const dashboard = document.querySelector(
                '.menu a[href="#dashboard"]'
            );

            if (dashboard) {
                dashboard.click();
            }

            window.scrollTo(0, 0);

        } catch (e) {

            if (current !== generation) {
                return;
            }

            lock('No se pudo verificar el perfil de administrador. ');

            const retry = document.createElement('button');

            retry.textContent = 'Cerrar sesión y volver al login';
            retry.onclick = leave;

            status.append(retry);

        }

    }, () => {

        lock('No fue posible comprobar la sesión. Recarga la página.');

    });

} catch {

    lock('No fue posible conectar con Firebase. Recarga la página.');

}
