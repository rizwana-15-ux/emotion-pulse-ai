const video = document.getElementById("video");
const emotionText = document.getElementById("emotionText");
navigator.mediaDevices.getUserMedia({ video: true })
.then(stream => { video.srcObject = stream; })
.catch(error => { console.log(error); alert("Camera permission denied!"); });
