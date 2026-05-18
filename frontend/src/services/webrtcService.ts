class WebRTCService {
    localStream: MediaStream | null = null;
    remoteAudioElements: Map<string, HTMLAudioElement> = new Map();

    peerConnections: Map<string, RTCPeerConnection> = new Map();

    configuration = {
        iceServers: [
            {
                urls: 'stun:stun.l.google.com:19302'
            }
        ]
    };

    // =========================
    // TEACHER START MIC
    // =========================
    async startTeacherAudio() {
        this.localStream = await navigator.mediaDevices.getUserMedia({
            audio: true
        });

        return this.localStream;
    }

    // =========================
    // CREATE PEER CONNECTION
    // =========================
    createPeerConnection(socketId: string) {
        const existing = this.peerConnections.get(socketId);

        if (existing) {
            return existing;
        }

        const peerConnection = new RTCPeerConnection(this.configuration);

        // Add teacher audio tracks
        if (this.localStream) {
            this.localStream.getTracks().forEach(track => {
                peerConnection.addTrack(track, this.localStream!);
            });
        }

        // ICE candidates
        peerConnection.onicecandidate = (event) => {
            if (event.candidate) {
                console.log('ICE Candidate:', event.candidate);
            }
        };

        // Student receives audio
        peerConnection.ontrack = (event) => {
            console.log('🎧 Remote track received');

            let audio = this.remoteAudioElements.get(socketId);

            if (!audio) {
                audio = new Audio();
                audio.autoplay = true;

                this.remoteAudioElements.set(socketId, audio);
            }

            audio.srcObject = event.streams[0];
        };

        // Debug states
        peerConnection.onconnectionstatechange = () => {
            console.log(
                '🔗 Connection State:',
                socketId,
                peerConnection.connectionState
            );
        };

        peerConnection.onsignalingstatechange = () => {
            console.log(
                '📡 Signaling State:',
                socketId,
                peerConnection.signalingState
            );
        };

        this.peerConnections.set(socketId, peerConnection);

        return peerConnection;
    }

    // =========================
    // TEACHER CREATE OFFER
    // =========================
    async createOffer(socketId: string) {
        const peerConnection = this.createPeerConnection(socketId);

        // IMPORTANT
        // Don't create offer again if already connected
        if (peerConnection.signalingState !== 'stable') {
            console.log(
                '⚠️ Skipping offer creation because signaling state is:',
                peerConnection.signalingState
            );

            return null;
        }

        const offer = await peerConnection.createOffer();

        await peerConnection.setLocalDescription(offer);

        console.log('📤 Offer Created');

        return offer;
    }

    // =========================
    // STUDENT HANDLE OFFER
    // =========================
    async handleOffer(
    socketId: string,
    offer: RTCSessionDescriptionInit
) {

    // ALWAYS CREATE NEW PC FOR STUDENT
    const peerConnection = new RTCPeerConnection(this.configuration);

    peerConnection.ontrack = (event) => {
        console.log('🎧 Remote track received');

        let audio = this.remoteAudioElements.get(socketId);

        if (!audio) {
            audio = new Audio();
            audio.autoplay = true;

            this.remoteAudioElements.set(socketId, audio);
        }

        audio.srcObject = event.streams[0];
    };

    peerConnection.onicecandidate = (event) => {
        if (event.candidate) {
            console.log('ICE Candidate:', event.candidate);
        }
    };

    await peerConnection.setRemoteDescription(
        new RTCSessionDescription(offer)
    );

    console.log('📥 Offer received');

    const answer = await peerConnection.createAnswer();

    await peerConnection.setLocalDescription(answer);

    console.log('📤 Answer created');

    // STORE AFTER SUCCESS
    this.peerConnections.set(socketId, peerConnection);

    return answer;
}

    // =========================
    // TEACHER HANDLE ANSWER
    // =========================
    async handleAnswer(
        socketId: string,
        answer: RTCSessionDescriptionInit
    ) {
        const peerConnection = this.peerConnections.get(socketId);

        if (!peerConnection) {
            console.log('❌ PeerConnection not found');
            return;
        }

        // THIS FIXES YOUR ERROR
        if (peerConnection.signalingState !== 'have-local-offer') {
            console.log(
                '⚠️ Cannot set remote answer in state:',
                peerConnection.signalingState
            );

            return;
        }

        await peerConnection.setRemoteDescription(
            new RTCSessionDescription(answer)
        );

        console.log('✅ Answer applied');
    }

    // =========================
    // STOP AUDIO
    // =========================
    stopAudio() {
        if (this.localStream) {
            this.localStream.getTracks().forEach(track => {
                track.stop();
            });
        }

        this.peerConnections.forEach(pc => {
            pc.close();
        });

        this.peerConnections.clear();

        this.remoteAudioElements.forEach(audio => {
            audio.pause();
        });

        this.remoteAudioElements.clear();

        this.localStream = null;
    }
}

export const webRTCService = new WebRTCService();