// Inisialisasi Scene, Camera, dan Renderer
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x87ceeb);
scene.fog = new THREE.Fog(0x87ceeb, 40, 220);

const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
document.body.appendChild(renderer.domElement);

// Pencahayaan
const ambientLight = new THREE.AmbientLight(0xffffff, 0.6);
scene.add(ambientLight);

const dirLight = new THREE.DirectionalLight(0xffffff, 0.8);
dirLight.position.set(50, 100, 50);
dirLight.castShadow = true;
dirLight.shadow.mapSize.width = 2048;
dirLight.shadow.mapSize.height = 2048;
scene.add(dirLight);

// Lantai Arena (Pulau Pertempuran)
const groundGeo = new THREE.PlaneGeometry(300, 300);
const groundMat = new THREE.MeshStandardMaterial({ color: 0x3b7a57 });
const ground = new THREE.Mesh(groundGeo, groundMat);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

// Zona Aman (Battle Royale Circle)
let zoneRadius = 110;
const zoneGeo = new THREE.CylinderGeometry(zoneRadius, zoneRadius, 40, 64, 1, true);
const zoneMat = new THREE.MeshBasicMaterial({
    color: 0x0088ff,
    transparent: true,
    opacity: 0.25,
    side: THREE.DoubleSide
});
const zoneMesh = new THREE.Mesh(zoneGeo, zoneMat);
zoneMesh.position.y = 20;
scene.add(zoneMesh);

// Rintangan / Bangunan / Cover
const obstacles = [];
const boxMat = new THREE.MeshStandardMaterial({ color: 0x8b5a2b });
const wallMat = new THREE.MeshStandardMaterial({ color: 0x777777 });

function createObstacle(x, y, z, w, h, d, isWall = false) {
    const geo = new THREE.BoxGeometry(w, h, d);
    const mesh = new THREE.Mesh(geo, isWall ? wallMat : boxMat);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);
    obstacles.push(mesh);
}

// Membuat beberapa bangunan dan kotak perlindungan acak
for (let i = 0; i < 35; i++) {
    const x = (Math.random() - 0.5) * 180;
    const z = (Math.random() - 0.5) * 180;
    if (Math.abs(x) < 10 && Math.abs(z) < 10) continue; // Area spawn aman
    const isWall = Math.random() > 0.5;
    if (isWall) {
        createObstacle(x, 2, z, 8, 4, 1.5, true);
    } else {
        createObstacle(x, 1.5, z, 3, 3, 3, false);
    }
}

// Status Pemain
const player = {
    hp: 100,
    ammo: 30,
    maxAmmo: 30,
    kills: 0,
    speed: 0.22,
    sprintSpeed: 0.36,
    velocityY: 0,
    isGrounded: true,
    isReloading: false,
    isDead: false
};

camera.position.set(0, 2, 0);

// Kontrol Pointer Lock & Keyboard
let yaw = 0;
let pitch = 0;
const keys = {};

document.body.addEventListener('click', () => {
    if (!player.isDead) {
        document.body.requestPointerLock();
    }
});

document.addEventListener('pointerlockchange', () => {
    const inst = document.getElementById('instructions');
    if (document.pointerLockElement === document.body) {
        inst.style.display = 'none';
    } else if (!player.isDead) {
        inst.style.display = 'block';
    }
});

document.addEventListener('mousemove', (e) => {
    if (document.pointerLockElement === document.body && !player.isDead) {
        yaw -= e.movementX * 0.0022;
        pitch -= e.movementY * 0.0022;
        pitch = Math.max(-Math.PI / 2.2, Math.min(Math.PI / 2.2, pitch));
        camera.rotation.order = 'YXZ';
        camera.rotation.y = yaw;
        camera.rotation.x = pitch;
    }
});

document.addEventListener('keydown', (e) => {
    keys[e.code] = true;
    if (e.code === 'KeyR' && !player.isReloading && player.ammo < player.maxAmmo) {
        reloadWeapon();
    }
});

document.addEventListener('keyup', (e) => {
    keys[e.code] = false;
});

function reloadWeapon() {
    player.isReloading = true;
    document.getElementById('ammo').innerText = "Reloading...";
    setTimeout(() => {
        player.ammo = player.maxAmmo;
        player.isReloading = false;
        updateHUD();
    }, 1200);
}

// Senjata Visual di Tangan (First-Person Gun)
const gunGeo = new THREE.BoxGeometry(0.15, 0.15, 0.6);
const gunMat = new THREE.MeshStandardMaterial({ color: 0x222222 });
const gun = new THREE.Mesh(gunGeo, gunMat);
gun.position.set(0.28, -0.25, -0.45);
camera.add(gun);
scene.add(camera);

// Musuh AI Bot
const enemies = [];
const enemyGeo = new THREE.BoxGeometry(1.2, 2.4, 1.2);

function spawnEnemy() {
    if (enemies.length >= 10 || player.isDead) return;
    const mat = new THREE.MeshStandardMaterial({ color: 0xd9381e });
    const enemy = new THREE.Mesh(enemyGeo, mat);
    const angle = Math.random() * Math.PI * 2;
    const dist = 35 + Math.random() * 55;
    enemy.position.set(Math.cos(angle) * dist, 1.2, Math.sin(angle) * dist);
    enemy.castShadow = true;
    enemy.userData = { hp: 100, lastShot: 0 };
    scene.add(enemy);
    enemies.push(enemy);
}

// Spawn awal 6 bot
for (let i = 0; i < 6; i++) spawnEnemy();
setInterval(spawnEnemy, 4000);

// Sistem Tembak (Raycasting)
const raycaster = new THREE.Raycaster();
const bullets = [];

document.addEventListener('mousedown', (e) => {
    if (e.button === 0 && document.pointerLockElement === document.body && !player.isDead) {
        shoot();
    }
});

function shoot() {
    if (player.isReloading || player.ammo <= 0) {
        if (player.ammo <= 0 && !player.isReloading) reloadWeapon();
        return;
    }

    player.ammo--;
    updateHUD();

    // Efek recoil senjata
    gun.position.z = -0.35;
    setTimeout(() => { gun.position.z = -0.45; }, 80);

    // Visual peluru tracer
    const tracerGeo = new THREE.SphereGeometry(0.06, 8, 8);
    const tracerMat = new THREE.MeshBasicMaterial({ color: 0xffff00 });
    const tracer = new THREE.Mesh(tracerGeo, tracerMat);
    tracer.position.copy(camera.position);
    const dir = new THREE.Vector3();
    camera.getWorldDirection(dir);
    tracer.userData = { velocity: dir.clone().multiplyScalar(3.5), life: 40 };
    scene.add(tracer);
    bullets.push(tracer);

    // Hit detection
    raycaster.setFromCamera(new THREE.Vector2(0, 0), camera);
    const hitObjects = [...enemies, ...obstacles];
    const intersects = raycaster.intersectObjects(hitObjects);

    if (intersects.length > 0) {
        const hit = intersects[0].object;
        if (enemies.includes(hit)) {
            hit.userData.hp -= 35;
            hit.material.color.setHex(0xffffff);
            setTimeout(() => {
                if (hit.material) hit.material.color.setHex(0xd9381e);
            }, 100);

            if (hit.userData.hp <= 0) {
                scene.remove(hit);
                enemies.splice(enemies.indexOf(hit), 1);
                player.kills++;
                updateHUD();
            }
        }
    }
}

function updateHUD() {
    document.getElementById('hp').innerText = Math.max(0, Math.floor(player.hp));
    if (!player.isReloading) {
        document.getElementById('ammo').innerText = player.ammo;
    }
    document.getElementById('kills').innerText = player.kills;
    document.getElementById('zone').innerText = Math.floor(zoneRadius);
}

function endGame(titleText) {
    player.isDead = true;
    document.exitPointerLock();
    document.getElementById('end-title').innerText = titleText;
    document.getElementById('final-kills').innerText = player.kills;
    document.getElementById('game-over').classList.remove('hidden');
}

// Loop Utama Game
function animate() {
    requestAnimationFrame(animate);
    if (player.isDead) return;

    // Gerakan Pemain
    const moveSpeed = keys['ShiftLeft'] ? player.sprintSpeed : player.speed;
    const forward = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
    const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));

    if (keys['KeyW']) camera.position.addScaledVector(forward, moveSpeed);
    if (keys['KeyS']) camera.position.addScaledVector(forward, -moveSpeed);
    if (keys['KeyD']) camera.position.addScaledVector(right, moveSpeed);
    if (keys['KeyA']) camera.position.addScaledVector(right, -moveSpeed);

    // Lompat & Gravitasi
    if (keys['Space'] && player.isGrounded) {
        player.velocityY = 0.25;
        player.isGrounded = false;
    }
    camera.position.y += player.velocityY;
    if (camera.position.y > 2) {
        player.velocityY -= 0.012;
    } else {
        camera.position.y = 2;
        player.velocityY = 0;
        player.isGrounded = true;
    }

    // Penyusutan Zona Aman
    if (zoneRadius > 15) {
        zoneRadius -= 0.015;
        zoneMesh.scale.set(zoneRadius / 110, 1, zoneRadius / 110);
    }
    const distFromCenter = Math.hypot(camera.position.x, camera.position.z);
    if (distFromCenter > zoneRadius) {
        player.hp -= 0.08;
        if (player.hp <= 0) endGame("ELIMINATED BY ZONE");
    }

    // AI Bot Musuh bergerak mengejar & menembak
    const now = Date.now();
    enemies.forEach((enemy) => {
        const toPlayer = new THREE.Vector3().subVectors(camera.position, enemy.position);
        toPlayer.y = 0;
        const dist = toPlayer.length();

        if (dist > 8) {
            toPlayer.normalize();
            enemy.position.addScaledVector(toPlayer, 0.07);
        } else if (now - enemy.userData.lastShot > 1500) {
            // Bot menyerang pemain
            enemy.userData.lastShot = now;
            player.hp -= 8;
            if (player.hp <= 0) endGame("ELIMINATED BY BOT");
        }
        enemy.lookAt(camera.position.x, 1.2, camera.position.z);
    });

    // Update Peluru Visual
    for (let i = bullets.length - 1; i >= 0; i--) {
        const b = bullets[i];
        b.position.add(b.userData.velocity);
        b.userData.life--;
        if (b.userData.life <= 0) {
            scene.remove(b);
            bullets.splice(i, 1);
        }
    }

    updateHUD();
    renderer.render(scene, camera);
}

window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
});

animate();
