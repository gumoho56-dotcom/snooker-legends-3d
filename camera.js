
/* ============================================================
   SNOOKER LEGENDS 3D ONLINE
   ADVANCED REAL REAR CAMERA SYSTEM
   Version 2.0

   FEATURES
   ------------------------------------------------------------
   1. Real rear camera access
   2. Rear camera only
   3. Browser permission handling
   4. Live video rendering
   5. Camera status monitoring
   6. Camera device detection
   7. Camera error handling
   8. Camera stream cleanup
   9. Duplicate camera prevention
   10. Video playback management
   11. Camera interruption detection
   12. Mobile browser support
   13. 3D rendering integration support
   14. Camera lifecycle management

   IMPORTANT:
   This file does not automatically start the camera.
   Call startRearCamera() from a user interaction.
   ============================================================ */


/* ============================================================
   SECTION 1: CAMERA CONFIGURATION
   ============================================================ */

const CAMERA_CONFIG = {

    // Rear camera only
    facingMode: "environment",

    // Preferred camera resolution
    width: 1920,
    height: 1080,

    // Preferred frame rate
    frameRate: 30,

    // Camera video settings
    audio: false,

    // Video element settings
    autoplay: true,
    muted: true,
    playsInline: true,

    // Video initialization timeout
    videoTimeout: 15000,

    // Enable console information
    debug: true
};


/* ============================================================
   SECTION 2: CAMERA STATE
   ============================================================ */

const cameraState = {

    stream: null,

    video: null,

    active: false,

    starting: false,

    stopping: false,

    permissionGranted: false,

    deviceId: null,

    error: null,

    lastStartedAt: null,

    lastStoppedAt: null,

    trackSettings: null,

    listeners: new Map(),

    generation: 0
};


/* ============================================================
   SECTION 3: LOGGING SYSTEM
   ============================================================ */

function cameraLog(...args) {

    if (CAMERA_CONFIG.debug) {
        console.log(
            "[SNOOKER CAMERA]",
            ...args
        );
    }

}


function cameraWarning(...args) {

    console.warn(
        "[SNOOKER CAMERA]",
        ...args
    );

}


function cameraErrorLog(...args) {

    console.error(
        "[SNOOKER CAMERA]",
        ...args
    );

}


/* ============================================================
   SECTION 4: EVENT SYSTEM
   ============================================================ */

/*
Available events:

camera:requesting
camera:started
camera:stopped
camera:error
camera:ended
camera:permission
camera:devicechange
camera:trackchange
*/

export function onCameraEvent(eventName, callback) {

    if (typeof callback !== "function") {
        throw new TypeError(
            "Camera event callback must be a function"
        );
    }

    if (!cameraState.listeners.has(eventName)) {

        cameraState.listeners.set(
            eventName,
            new Set()
        );

    }

    cameraState.listeners
        .get(eventName)
        .add(callback);

    // Return unsubscribe function
    return () => {

        const listeners =
            cameraState.listeners.get(eventName);

        if (listeners) {
            listeners.delete(callback);
        }

    };

}


function emitCameraEvent(eventName, detail = {}) {

    const listeners =
        cameraState.listeners.get(eventName);

    if (!listeners) {
        return;
    }

    for (const callback of listeners) {

        try {

            callback({
                type: eventName,
                detail,
                state: getCameraStatus()
            });

        } catch (error) {

            cameraErrorLog(
                "Event callback error:",
                error
            );

        }

    }

}


/* ============================================================
   SECTION 5: BROWSER SUPPORT CHECK
   ============================================================ */

export function isCameraSupported() {

    return !!(
        navigator.mediaDevices &&
        typeof navigator.mediaDevices.getUserMedia === "function"
    );

}


export function isSecureCameraContext() {

    return window.isSecureContext === true;

}


export function getCameraSupport() {

    return {

        supported: isCameraSupported(),

        secureContext: isSecureCameraContext(),

        mediaDevices: !!navigator.mediaDevices,

        getUserMedia: !!(
            navigator.mediaDevices &&
            navigator.mediaDevices.getUserMedia
        ),

        userAgent: navigator.userAgent

    };

}


/* ============================================================
   SECTION 6: CHECK CAMERA PERMISSION
   ============================================================ */

export async function checkCameraPermission() {

    if (!navigator.permissions ||
        !navigator.permissions.query) {

        return {
            supported: false,
            state: "unknown"
        };

    }

    try {

        const permission =
            await navigator.permissions.query({
                name: "camera"
            });

        cameraState.permissionGranted =
            permission.state === "granted";

        return {

            supported: true,

            state: permission.state

        };

    } catch (error) {

        cameraWarning(
            "Camera permission query unavailable:",
            error
        );

        return {

            supported: false,

            state: "unknown"

        };

    }

}


/* ============================================================
   SECTION 7: FIND VIDEO ELEMENT
   ============================================================ */

function findVideoElement(target) {

    if (target instanceof HTMLVideoElement) {
        return target;
    }

    if (typeof target === "string") {

        const element =
            document.querySelector(target);

        if (element instanceof HTMLVideoElement) {
            return element;
        }

    }

    return null;

}


/* ============================================================
   SECTION 8: PREPARE VIDEO ELEMENT
   ============================================================ */

function prepareVideoElement(video) {

    if (!video) {

        throw new Error(
            "ไม่พบพื้นที่แสดงภาพกล้อง"
        );

    }

    video.autoplay = true;

    video.muted = true;

    video.playsInline = true;

    video.setAttribute(
        "autoplay",
        ""
    );

    video.setAttribute(
        "muted",
        ""
    );

    video.setAttribute(
        "playsinline",
        ""
    );

    video.setAttribute(
        "webkit-playsinline",
        ""
    );

    video.preload = "auto";

    video.controls = false;

    video.disablePictureInPicture = true;

    return video;

}


/* ============================================================
   SECTION 9: CAMERA CONSTRAINTS
   ============================================================ */

function createCameraConstraints() {

    return {

        audio: false,

        video: {

            facingMode: {

                exact: CAMERA_CONFIG.facingMode

            },

            width: {

                ideal: CAMERA_CONFIG.width

            },

            height: {

                ideal: CAMERA_CONFIG.height

            },

            frameRate: {

                ideal: CAMERA_CONFIG.frameRate,

                max: 30

            }

        }

    };

}


/* ============================================================
   SECTION 10: WAIT FOR VIDEO READY
   ============================================================ */

function waitForVideoReady(video, timeout = 15000) {

    return new Promise((resolve, reject) => {

        let completed = false;

        const cleanup = () => {

            clearTimeout(timer);

            video.removeEventListener(
                "loadedmetadata",
                onReady
            );

            video.removeEventListener(
                "error",
                onError
            );

        };


        const finish = (callback, value) => {

            if (completed) {
                return;
            }

            completed = true;

            cleanup();

            callback(value);

        };


        const onReady = () => {

            if (
                video.videoWidth > 0 &&
                video.videoHeight > 0
            ) {

                finish(resolve, video);

            }

        };


        const onError = () => {

            finish(
                reject,
                new Error(
                    "ไม่สามารถอ่านภาพจากกล้องได้"
                )
            );

        };


        const timer = setTimeout(() => {

            finish(
                reject,
                new Error(
                    "หมดเวลารอภาพจากกล้อง"
                )
            );

        }, timeout);


        video.addEventListener(
            "loadedmetadata",
            onReady
        );

        video.addEventListener(
            "error",
            onError
        );


        // Handle already loaded video
        if (
            video.readyState >= 1 &&
            video.videoWidth > 0
        ) {

            finish(resolve, video);

        }

    });

}


/* ============================================================
   SECTION 11: ERROR TRANSLATION
   ============================================================ */

export function getCameraErrorMessage(error) {

    if (!error) {

        return "ไม่สามารถเปิดกล้องได้";

    }


    switch (error.name) {

        case "NotAllowedError":

        case "PermissionDeniedError":

            return (
                "คุณยังไม่ได้อนุญาตให้เว็บไซต์ใช้กล้อง " +
                "กรุณาอนุญาตการเข้าถึงกล้องในเบราว์เซอร์"
            );


        case "NotFoundError":

        case "DevicesNotFoundError":

            return (
                "ไม่พบกล้องหลังในอุปกรณ์นี้"
            );


        case "OverconstrainedError":

        case "ConstraintNotSatisfiedError":

            return (
                "ไม่สามารถเปิดกล้องหลังตามการตั้งค่าที่ร้องขอได้"
            );


        case "NotReadableError":

        case "TrackStartError":

            return (
                "กล้องกำลังถูกใช้งานโดยแอปพลิเคชันอื่น"
            );


        case "SecurityError":

            return (
                "ไม่สามารถเข้าถึงกล้องได้เนื่องจากข้อจำกัดด้านความปลอดภัย"
            );


        case "AbortError":

            return (
                "การเปิดกล้องถูกยกเลิก กรุณาลองอีกครั้ง"
            );


        default:

            return (
                error.message ||
                "เกิดข้อผิดพลาดระหว่างเปิดกล้อง"
            );

    }

}


/* ============================================================
   SECTION 12: STOP EXISTING CAMERA STREAM
   ============================================================ */

function releaseStream(stream) {

    if (!stream) {
        return;
    }

    for (const track of stream.getTracks()) {

        try {

            track.onended = null;

            track.onmute = null;

            track.onunmute = null;

            track.stop();

        } catch (error) {

            cameraWarning(
                "Could not stop camera track:",
                error
            );

        }

    }

}


/* ============================================================
   SECTION 13: START REAR CAMERA
   ============================================================ */

/*
Usage:

const result = await startRearCamera(
    "#cameraVideo"
);

if (result.success) {
    console.log("Camera ready");
}
*/

export async function startRearCamera(
    videoTarget = "#cameraVideo"
) {

    // Prevent duplicate starts
    if (cameraState.starting) {

        return {

            success: false,

            message: "กำลังเปิดกล้อง กรุณารอสักครู่"

        };

    }


    // Prevent unnecessary restart
    if (
        cameraState.active &&
        cameraState.stream &&
        cameraState.stream.active
    ) {

        return {

            success: true,

            message: "กล้องเปิดอยู่แล้ว",

            stream: cameraState.stream

        };

    }


    cameraState.starting = true;

    cameraState.error = null;

    const generation =
        ++cameraState.generation;


    emitCameraEvent(
        "camera:requesting"
    );


    let newStream = null;

    try {

        cameraLog(
            "Starting rear camera..."
        );


        // Check browser support
        if (!isCameraSupported()) {

            throw new Error(
                "เบราว์เซอร์นี้ไม่รองรับระบบกล้อง"
            );

        }


        // Check HTTPS
        if (!isSecureCameraContext()) {

            throw new Error(
                "กรุณาเปิดเว็บไซต์ผ่าน HTTPS เพื่อใช้งานกล้อง"
            );

        }


        // Find video element
        const video =
            findVideoElement(videoTarget);


        if (!video) {

            throw new Error(
                "ไม่พบ video element สำหรับแสดงภาพกล้อง"
            );

        }


        prepareVideoElement(video);


        // Release previous stream
        if (cameraState.stream) {

            const previousStream =
                cameraState.stream;

            cameraState.stream = null;

            cameraState.active = false;

            releaseStream(previousStream);

        }


        cameraState.video = video;


        // Request rear camera
        cameraLog(
            "Requesting rear camera permission..."
        );


        newStream =
            await navigator.mediaDevices.getUserMedia(
                createCameraConstraints()
            );


        // Cancel stale request if another action occurred
        if (
            generation !== cameraState.generation
        ) {

            releaseStream(newStream);

            return {

                success: false,

                message: "การเปิดกล้องถูกยกเลิก"

            };

        }


        // Verify video track exists
        const videoTracks =
            newStream.getVideoTracks();


        if (!videoTracks.length) {

            throw new Error(
                "ไม่พบภาพจากกล้อง"
            );

        }


        const videoTrack =
            videoTracks[0];


        // Verify rear camera when device label is available
        const settings =
            videoTrack.getSettings();

        cameraLog(
            "Camera settings:",
            settings
        );


        // Attach stream
        cameraState.stream = newStream;

        cameraState.deviceId =
            settings.deviceId || null;

        cameraState.trackSettings =
            settings;

        cameraState.permissionGranted = true;


        video.srcObject = newStream;


        // Wait for video metadata
        await waitForVideoReady(
            video,
            CAMERA_CONFIG.videoTimeout
        );


        // Start actual playback
        await video.play();


        // Verify request is still current
        if (
            generation !== cameraState.generation
        ) {

            releaseStream(newStream);

            return {

                success: false,

                message: "การเปิดกล้องถูกยกเลิก"

            };

        }


        // Update state
        cameraState.active = true;

        cameraState.starting = false;

        cameraState.error = null;

        cameraState.lastStartedAt =
            Date.now();


        // Attach track events
        attachTrackEvents(
            videoTrack,
            generation
        );


        cameraLog(
            "Rear camera started successfully"
        );


        emitCameraEvent(
            "camera:started",
            {
                width: video.videoWidth,
                height: video.videoHeight,
                settings
            }
        );


        return {

            success: true,

            message: "เปิดกล้องหลังสำเร็จ",

            stream: newStream,

            video,

            settings

        };


    } catch (error) {

        // Release stream if initialization failed
        if (newStream) {

            releaseStream(newStream);

        }


        if (
            generation === cameraState.generation
        ) {

            cameraState.stream = null;

            cameraState.active = false;

            cameraState.starting = false;

            cameraState.error = error;

        }


        const message =
            getCameraErrorMessage(error);


        cameraErrorLog(
            message,
            error
        );


        emitCameraEvent(
            "camera:error",
            {
                error,
                message
            }
        );


        return {

            success: false,

            message,

            error

        };

    }

}


/* ============================================================
   SECTION 14: CAMERA TRACK EVENTS
   ============================================================ */

function attachTrackEvents(
    track,
    generation
) {

    track.onended = () => {

        if (
            generation !== cameraState.generation
        ) {
            return;
        }

        cameraState.active = false;

        cameraState.lastStoppedAt =
            Date.now();


        cameraWarning(
            "Camera track ended"
        );


        emitCameraEvent(
            "camera:ended"
        );

    };


    track.onmute = () => {

        cameraWarning(
            "Camera track muted"
        );

        emitCameraEvent(
            "camera:trackchange",
            {
                muted: true
            }
        );

    };


    track.onunmute = () => {

        cameraLog(
            "Camera track resumed"
        );

        emitCameraEvent(
            "camera:trackchange",
            {
                muted: false
            }
        );

    };

}


/* ============================================================
   SECTION 15: STOP REAR CAMERA
   ============================================================ */

export function stopRearCamera() {

    cameraLog(
        "Stopping rear camera..."
    );


    // Invalidate pending camera requests
    cameraState.generation++;


    cameraState.stopping = true;


    const stream =
        cameraState.stream;

    const video =
        cameraState.video;


    cameraState.stream = null;

    cameraState.video = null;

    cameraState.active = false;

    cameraState.starting = false;

    cameraState.permissionGranted = false;

    cameraState.deviceId = null;

    cameraState.trackSettings = null;


    // Stop camera tracks
    if (stream) {

        releaseStream(stream);

    }


    // Detach video
    if (video) {

        try {

            video.pause();

            video.srcObject = null;

            video.removeAttribute(
                "src"
            );

        } catch (error) {

            cameraWarning(
                "Video cleanup error:",
                error
            );

        }

    }


    cameraState.stopping = false;

    cameraState.lastStoppedAt =
        Date.now();


    cameraLog(
        "Camera stopped successfully"
    );


    emitCameraEvent(
        "camera:stopped"
    );


    return true;

}


/* ============================================================
   SECTION 16: CAMERA STATUS
   ============================================================ */

export function isRearCameraActive() {

    if (!cameraState.stream) {
        return false;
    }

    return cameraState.stream
        .getVideoTracks()
        .some(track =>
            track.readyState === "live"
        );

}


export function getCameraStatus() {

    return {

        active: cameraState.active,

        starting: cameraState.starting,

        stopping: cameraState.stopping,

        permissionGranted:
            cameraState.permissionGranted,

        deviceId:
            cameraState.deviceId,

        error:
            cameraState.error
                ? getCameraErrorMessage(
                    cameraState.error
                )
                : null,

        lastStartedAt:
            cameraState.lastStartedAt,

        lastStoppedAt:
            cameraState.lastStoppedAt,

        streamActive:
            !!(
                cameraState.stream &&
                cameraState.stream.active
            )

    };

}


/* ============================================================
   SECTION 17: GET CURRENT STREAM
   ============================================================ */

export function getRearCameraStream() {

    return cameraState.stream;

}


export function getRearCameraVideo() {

    return cameraState.video;

}


/* ============================================================
   SECTION 18: GET CAMERA INFORMATION
   ============================================================ */

export function getRearCameraInformation() {

    if (!cameraState.stream) {

        return null;

    }


    const track =
        cameraState.stream.getVideoTracks()[0];


    if (!track) {

        return null;

    }


    return {

        label: track.label,

        settings: track.getSettings(),

        capabilities:
            track.getCapabilities
                ? track.getCapabilities()
                : null,

        readyState: track.readyState,

        enabled: track.enabled,

        muted: track.muted

    };

}


/* ============================================================
   SECTION 19: ENUMERATE CAMERA DEVICES
   ============================================================ */

export async function getAvailableCameras() {

    if (!navigator.mediaDevices ||
        !navigator.mediaDevices.enumerateDevices) {

        return [];

    }


    try {

        const devices =
            await navigator.mediaDevices.enumerateDevices();


        return devices

            .filter(device =>
                device.kind === "videoinput"
            )

            .map(device => ({

                deviceId: device.deviceId,

                label:
                    device.label || "Camera"

            }));


    } catch (error) {

        cameraErrorLog(
            "Could not list camera devices:",
            error
        );

        return [];

    }

}


/* ============================================================
   SECTION 20: CAMERA DEVICE CHANGE MONITOR
   ============================================================ */

if (
    navigator.mediaDevices &&
    navigator.mediaDevices.addEventListener
) {

    navigator.mediaDevices.addEventListener(
        "devicechange",
        async () => {

            cameraLog(
                "Camera devices changed"
            );

            const cameras =
                await getAvailableCameras();


            emitCameraEvent(
                "camera:devicechange",
                {
                    cameras
                }
            );

        }
    );

}


/* ============================================================
   SECTION 21: VIDEO ELEMENT SIZE
   ============================================================ */

export function getCameraVideoSize() {

    const video =
        cameraState.video;


    if (!video) {

        return {

            width: 0,

            height: 0

        };

    }


    return {

        width: video.videoWidth,

        height: video.videoHeight,

        aspectRatio:
            video.videoHeight
                ? video.videoWidth / video.videoHeight
                : 0

    };

}


/* ============================================================
   SECTION 22: VISIBILITY MANAGEMENT
   ============================================================ */

/*
If the player leaves the page or switches tabs,
the application can decide whether to stop the camera.

This module does not automatically stop the camera
on every visibility change because the game may need
to manage the AR session itself.
*/

export function isCameraPageVisible() {

    return !document.hidden;

}


/* ============================================================
   SECTION 23: CAMERA CLEANUP
   ============================================================ */

export function destroyCameraSystem() {

    stopRearCamera();


    cameraState.listeners.clear();


    cameraLog(
        "Camera system destroyed"
    );


    return true;

}


/* ============================================================
   SECTION 24: DEFAULT CAMERA EXPORT
   ============================================================ */

const CameraSystem = {

    start: startRearCamera,

    stop: stopRearCamera,

    active: isRearCameraActive,

    status: getCameraStatus,

    support: getCameraSupport,

    permission: checkCameraPermission,

    devices: getAvailableCameras,

    information: getRearCameraInformation,

    stream: getRearCameraStream,

    video: getRearCameraVideo,

    videoSize: getCameraVideoSize,

    on: onCameraEvent,

    destroy: destroyCameraSystem

};


export default CameraSystem;


/* ============================================================
   END OF SNOOKER CAMERA SYSTEM
   ============================================================ */
