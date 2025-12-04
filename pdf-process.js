let pdfjsLib = null;
let currentFile = null;

// Wait for PDF.js to load
window.addEventListener('pdfjsReady', function () {
    pdfjsLib = window.pdfjsLib || window['pdfjs-dist'];
    console.log('PDF.js loaded');
});

// File input handler – only set currentFile and enable the process button
document.getElementById('fileInput').addEventListener('change', function (e) {
    const processBtn = document.getElementById('processBtn');

    if (e.target.files.length > 0) {
        currentFile = e.target.files[0];
        console.log('Selected file:', currentFile.name);

        if (processBtn) {
            processBtn.disabled = false;
        }
    } else {
        currentFile = null;
        if (processBtn) {
            processBtn.disabled = true;
        }
    }
});

// Extract text from PDF
async function extractTextFromPDF(file) {
    if (!pdfjsLib) {
        pdfjsLib = await waitForPdfJs();
    }

    const arrayBuffer = await file.arrayBuffer();
    const pdfDocument = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;

    let fullText = '';

    for (let pageNum = 1; pageNum <= pdfDocument.numPages; pageNum++) {
        const page = await pdfDocument.getPage(pageNum);
        const textContent = await page.getTextContent();

        const lineGroups = {};

        for (const item of textContent.items) {
            if (!item.str || item.str.trim() === '') continue;

            const y = item.transform ? Math.round(item.transform[5] * 3.33) / 3.33 : null;
            const x = item.transform ? item.transform[4] : 0;

            if (y === null) {
                const lastKey = Object.keys(lineGroups).sort((a, b) => parseFloat(b) - parseFloat(a))[0];
                if (lastKey) {
                    lineGroups[lastKey].push({ str: item.str, x: x });
                }
                continue;
            }

            const yKey = y.toString();
            if (!lineGroups[yKey]) {
                lineGroups[yKey] = [];
            }
            lineGroups[yKey].push({ str: item.str, x: x });
        }

        const sortedYKeys = Object.keys(lineGroups).sort((a, b) => parseFloat(b) - parseFloat(a));
        const pageLines = sortedYKeys.map(yKey => {
            const items = lineGroups[yKey];
            items.sort((a, b) => a.x - b.x);
            return items.map(item => item.str).join(' ');
        });

        const pageText = pageLines.join('\n');
        fullText += pageText + '\n';
    }

    return fullText;
}

function waitForPdfJs() {
    return new Promise((resolve, reject) => {
        const timeout = setTimeout(() => {
            reject(new Error('PDF.js failed to load'));
        }, 10000);

        const checkPdfJs = () => {
            if (window.pdfjsLib && window.pdfjsLib.getDocument) {
                clearTimeout(timeout);
                resolve(window.pdfjsLib);
                return true;
            } else if (window['pdfjs-dist'] && window['pdfjs-dist'].getDocument) {
                clearTimeout(timeout);
                window.pdfjsLib = window['pdfjs-dist'];
                resolve(window.pdfjsLib);
                return true;
            }
            return false;
        };

        window.addEventListener('pdfjsReady', checkPdfJs);
        checkPdfJs();

        const pollInterval = setInterval(() => {
            if (checkPdfJs()) {
                clearInterval(pollInterval);
            }
        }, 100);
    });
}


async function processPDFInternal() {
    if (!currentFile) {
        throw new Error('Please upload a PDF file first.');
    }

    const pdfText = await extractTextFromPDF(currentFile);

    if (typeof extractStructuredData === 'undefined') {
        throw new Error('Extraction function not loaded. Make sure extractData.js is included.');
    }

    const extractedData = extractStructuredData(pdfText, currentFile.name);

    window.extractedData = extractedData;
    console.log(JSON.stringify(extractedData, null, 2));

    const finalDataForAPI = extractedData;
    return finalDataForAPI;
}
