import React, { useCallback, useEffect, useState } from 'react'
import { useUser } from "../context/UserContext"
import { useLocation, useNavigate } from 'react-router-dom'
import toast from "react-hot-toast"
import compressImage from '../utilities/ImageCompressor';

function FileInput({
    label,
    files = [],
    setFiles,
    existingFiles = [],
    allFiles = [],
}) {

    const handleFileChange = async (e) => {
        if (!e.target.files) return;

        const selectedFiles = Array.from(e.target.files);

        try {
            // Filter duplicates by filename BEFORE compression
            const filteredSelectedFiles = selectedFiles.filter((file, index, arr) => {
                const name = file.name.trim();

                // Already uploaded earlier
                if (existingFiles.includes(name)) {
                    toast.error(`"${name}" is already uploaded earlier.`);
                    return false;
                }

                // Already selected in current files
                if (files.some(f => f.name.trim() === name)) {
                    toast.error(`"${name}" is already selected.`);
                    return false;
                }

                // Duplicate within the current file selection
                if (
                    arr.findIndex(
                        f => f.name.trim() === name
                    ) !== index
                ) {
                    toast.error(`"${name}" is selected more than once.`);
                    return false;
                }

                return true;
            });

            if (filteredSelectedFiles.length === 0) {
                e.target.value = "";
                return;
            }

            toast.loading("Compressing images...", {
                id: "compress",
            });

            const compressedFiles = await Promise.all(
                filteredSelectedFiles.map(async (file) => {
                    const compressed = await compressImage(file, 500);

                    // Make sure compressed file keeps original filename
                    return new File(
                        [compressed],
                        file.name,
                        {
                            type: compressed.type,
                            lastModified: file.lastModified,
                        }
                    );
                })
            );

            toast.dismiss("compress");

            setFiles(prev => [...prev, ...compressedFiles]);

        } catch (err) {
            toast.dismiss("compress");
            toast.error("Image compression failed.");
            console.error(err);
        } finally {
            e.target.value = "";
        }
    };

    const removeFile = (index) => {
        setFiles(prev => prev.filter((_, i) => i !== index));
    };

    return (
        <div className="w-full border border-white/20 rounded-xl p-4 bg-gray-900/40 hover:bg-gray-900/60 transition overflow-hidden">
            <label className="block text-sm mb-2 text-gray-300">
                {label}
            </label>

            <input
                type="file"
                multiple
                onChange={handleFileChange}
                className="w-full file:bg-cyan-600 file:hover:bg-cyan-700 file:border-0 file:rounded-md file:px-4 file:py-1 file:text-white text-gray-400 text-sm"
            />

            <ul className="mt-3 space-y-2">
                {files.map((file, index) => (
                    <li
                        key={`${file.name}-${file.lastModified}-${index}`}
                        className="flex justify-between items-center bg-gray-800 p-2 rounded"
                    >
                        <span className="truncate mr-2">
                            {file.name}
                        </span>

                        <button
                            type="button"
                            onClick={() => removeFile(index)}
                            className="text-red-500 hover:text-red-700 font-bold text-lg"
                        >
                            ✕
                        </button>
                    </li>
                ))}
            </ul>
        </div>
    );
}

export default function ClaimDetails() {

    const user = useUser()

    const { state } = useLocation()
    const navigate = useNavigate()
    const canUploadDocuments = String(user?.GROUP_CODE) === '0'
    const [intno, setIntno] = useState()
    const [detailData, setDetailData] = useState({})
    const [working, setWorking] = useState(false)

    const [basicData, setBasicData] = useState({})
    const [additionalData, setadditionalData] = useState([])
    const [additionalDocumentData, setadditionalDocumentData] = useState([])
    const [coverageData, setCoverageData] = useState([])

    const [documentData, setDocumentData] = useState([])
    const [selectedDoc, setSelectedDoc] = useState(null)
    const [showAll, setShowAll] = useState(false)
    const [showFullImage, setShowFullImage] = useState(false)

    const [prescriptionFiles, setPrescriptionFiles] = useState([]);
    const [testFiles, setTestFiles] = useState([]);
    const [receiptFiles, setReceiptFiles] = useState([]);
    const [dischargeFiles, setDischargeFiles] = useState([]);
    const [otherFiles, setOtherFiles] = useState([]);

    const baseURL = "http://localhost/web_docs/"

    const getDetails = useCallback(async (i) => {

        setWorking(true)

        try {

            const res = await fetch(
                `http://localhost:5002/api/grpclaimportal/claimDetails?intno=${i}`,
                {
                    method: "GET",
                    credentials: "include",
                }
            )

            const data = await res.json()


            if (data.status === 200) {
                setDetailData(data.result)
                setBasicData(data.result?.basicData[0])
                setadditionalData(data.result?.additionalData)
                setadditionalDocumentData(data.result?.additionaldocumentData)
                setCoverageData(data.result?.coverageDetails)
                setDocumentData(data.result?.documentList)

            } else {
                toast.error(`${data.message}`)
            }

        } catch (error) {
            toast.error(error)
        } finally {
            setWorking(false)
        }
    }, [])

    useEffect(() => {
        const requestedIntno = state?.intno ?? state?.claim?.INTNO ?? sessionStorage.getItem("intno")

        if (requestedIntno) {
            setIntno(requestedIntno)
            getDetails(requestedIntno)
        }

    }, [getDetails, state?.intno, state?.claim?.INTNO])

    const downloadReceiptPdf = async () => {
        setWorking(true)
        try {
            const response = await fetch(
                "http://localhost:5002/api/grpclaimportal/claimSettlementReport",
                {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                    },
                    body: JSON.stringify({
                        policyno: user?.POLICY_NO,
                        intno,
                        beneficiary: user?.USERNAME,
                    }),
                }
            );

            if (!response.ok) {
                throw new Error("Failed to generate PDF");
            }

            const blob = await response.blob();

            // Get filename from Content-Disposition header
            let filename = `Claim-Settlement-Receipt_${intno}.pdf`;

            const disposition = response.headers.get("Content-Disposition");
            if (disposition) {
                const match = disposition.match(/filename="?([^"]+)"?/);
                if (match) {
                    filename = match[1];
                }
            }

            // Download
            const url = window.URL.createObjectURL(blob);

            const link = document.createElement("a");
            link.href = url;
            link.download = filename;
            document.body.appendChild(link);
            link.click();
            link.remove();

            window.URL.revokeObjectURL(url);

        } catch (err) {
            console.error(err);
            alert("Unable to download PDF");
        } finally {
            setWorking(false)
        }
    };

    // const FileInput = ({ label, files, setFiles }) => {

    //     const existingFiles = documentData?.map(doc => doc.ORIGINAL_FILENAME?.trim()) || []

    //     const handleFileChange = (e) => {

    //         if (!e.target.files) return;

    //         const selectedFiles = Array.from(e.target.files);

    //         const filtered = selectedFiles.filter((file) => {

    //             const name = file.name.trim();

    //             // Check 1: Already uploaded before?
    //             if (existingFiles.includes(name)) {
    //                 toast.error(`"${name}" is already uploaded earlier.`);
    //                 return false;
    //             }

    //             // Check 2: Already selected now?
    //             if (files.some((f) => f.name.trim() === name)) {
    //                 toast.error(`"${name}" is already selected.`);
    //                 return false;
    //             }

    //             return true;
    //         });

    //         setFiles([...files, ...filtered]);
    //         e.target.value = "";
    //     };

    //     const removeFile = (fileName) => {
    //         setFiles(files.filter((f) => f.name !== fileName));
    //     };

    //     return (
    //         <div className="border border-white/20 rounded-xl p-4 bg-gray-900/40 hover:bg-gray-900/60 transition">
    //             <label className="block text-sm mb-2 text-gray-300">{label}</label>

    //             <input
    //                 type="file"
    //                 multiple
    //                 onChange={handleFileChange}
    //                 className="file:bg-cyan-600 file:hover:bg-cyan-700 file:border-0 file:rounded-md file:px-4 file:py-1 file:text-white text-gray-400 text-sm"
    //             />

    //             <ul className="mt-2">
    //                 {files.map((file) => (
    //                     <li
    //                         key={file.name}
    //                         className="flex justify-between items-center mt-1 bg-gray-800 p-2 rounded"
    //                     >
    //                         <span>{file.name}</span>
    //                         <button
    //                             type="button"
    //                             onClick={() => removeFile(file.name)}
    //                             className="text-red-500 hover:text-red-700 font-bold"
    //                         >
    //                             ✕
    //                         </button>
    //                     </li>
    //                 ))}
    //             </ul>
    //         </div>
    //     );
    // }

    const allSelectedFiles = [
        ...prescriptionFiles,
        ...testFiles,
        ...receiptFiles,
        ...dischargeFiles,
        ...otherFiles,
    ]

    const FullImageModal = () => {
        if (!showFullImage || !selectedDoc) return null;

        return (
            <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex justify-center items-center z-50 p-4">
                <div className="relative max-w-4xl max-h-[90vh]">

                    {/* Close Button */}
                    <button
                        className="absolute -top-3 -right-3 bg-red-600 hover:bg-red-700 text-white p-2 rounded-full shadow-lg"
                        onClick={() => setShowFullImage(false)}
                    >
                        ✕
                    </button>

                    {/* Full Image */}
                    <img
                        src={baseURL + selectedDoc.FILNAME}
                        alt="Full Document"
                        className="rounded-lg max-h-[90vh] object-contain shadow-xl"
                    />

                    {/* Description Under Image */}
                    <div className="mt-3 text-center text-gray-300">
                        <p className="font-semibold">{selectedDoc.DOC_DESCRIPTION}</p>
                        <p className="text-xs">Sl: {selectedDoc.SL}</p>
                    </div>
                </div>
            </div>
        );
    }

    const handleSubmit = async (e) => {
        e.preventDefault()

        if (!canUploadDocuments) {
            toast.error("You do not have permission to upload claim documents.")
            return
        }

        setWorking(true)

        if (allSelectedFiles.length === 0) {
            toast.error("Please attach at least one document before submitting.")
            setWorking(false)
            return
        }

        const submissionData = new FormData()

        submissionData.set("intno", intno)

        prescriptionFiles.forEach(file => submissionData.append("prescriptionFiles", file))
        dischargeFiles.forEach(file => submissionData.append("dischargeFiles", file))
        testFiles.forEach(file => submissionData.append("testFiles", file))
        receiptFiles.forEach(file => submissionData.append("receiptFiles", file))
        otherFiles.forEach(file => submissionData.append("otherFiles", file))

        try {
            const res = await fetch(
                `http://localhost:5002/api/grpclaimportal/claim/reUploadDocuments`,
                {
                    method: "POST",
                    body: submissionData,
                    credentials: "include",
                    headers: {
                        "x-claim-type": basicData.BENEFIT_CODE,
                    },
                }
            )

            const text = await res.text()
            let data

            try {

                data = JSON.parse(text)
                // console.log(data);
                if (data?.success) {
                    toast.success('Re-Upload Successfull')
                    setTimeout(() => {
                        navigate("/dashboard", { replace: true });
                        return;
                    }, 1000);
                } else {
                    toast.error('Re-Upload Failed')
                }

            } catch {
                console.error("Invalid JSON:", text)
                setWorking(false)
                return
            }

        } catch (err) {
            toast.error(`Upload failed: ${err}`)
            setWorking(false)
        } finally {
            setWorking(false)
        }
    }

    return (
        <div className="w-full text-white flex justify-center items-start p-2">
            {/* <Toaster /> */}
            <FullImageModal />

            {working && <div>Please Wait ... </div>}


            {!working &&

                <div className="w-full bg-white/10 backdrop-blur-md border border-white/20 rounded-2xl shadow-2xl p-3 sm:p-8 space-y-8">

                    <h1 className="text-center text-lg sm:text-3xl font-semibold text-cyan-400">Claim Details</h1>

                    <div className='w-full'>

                        {canUploadDocuments && basicData.STATUS === 8 && (
                            <div className='w-full mb-5'>

                                {/* Additional Document Description */}
                                <div className="mb-4">
                                    <p className="text-orange-400 text-base font-semibold">
                                        Additional Document Description:
                                    </p>
                                    <p className="text-orange-500 text-sm mt-2">
                                        {basicData.ADDITIONAL_DOCUMENT_LIST}
                                    </p>
                                </div>

                                <form id="additionalform" onSubmit={handleSubmit}>

                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                                        {basicData.BENEFIT_CODE === '102' && (
                                            <div className="min-w-0">
                                                <FileInput label="Discharge Files" files={dischargeFiles} setFiles={setDischargeFiles} existingFiles={documentData} allFiles={allSelectedFiles} />
                                            </div>
                                        )}
                                        <div className="min-w-0">
                                            <FileInput label="Prescription Files" files={prescriptionFiles} setFiles={setPrescriptionFiles} existingFiles={documentData} allFiles={allSelectedFiles} />
                                        </div>
                                        <div className="min-w-0">
                                            <FileInput label="Medical Test Files" files={testFiles} setFiles={setTestFiles} existingFiles={documentData} allFiles={allSelectedFiles} />
                                        </div>
                                        <div className="min-w-0">
                                            <FileInput label="Money Receipt/ Bill Files" files={receiptFiles} setFiles={setReceiptFiles} existingFiles={documentData} allFiles={allSelectedFiles} />
                                        </div>
                                        <div className="min-w-0">
                                            <FileInput label="Other Files" files={otherFiles} setFiles={setOtherFiles} existingFiles={documentData} allFiles={allSelectedFiles} />
                                        </div>
                                    </div>

                                    <div className="flex justify-center mt-5">
                                        <button
                                            type="submit"
                                            className="px-8 py-2 bg-cyan-600 hover:bg-cyan-700 text-white font-semibold text-sm rounded-md shadow-md transition-all hover:scale-105"
                                            disabled={working}
                                        >
                                            {
                                                working ? (
                                                    <div className="flex items-center justify-center gap-2">
                                                        <svg
                                                            className="animate-spin h-5 w-5 text-white"
                                                            xmlns="http://www.w3.org/2000/svg"
                                                            fill="none"
                                                            viewBox="0 0 24 24"
                                                        >
                                                            <circle
                                                                className="opacity-25"
                                                                cx="12"
                                                                cy="12"
                                                                r="10"
                                                                stroke="currentColor"
                                                                strokeWidth="4"
                                                            ></circle>
                                                            <path
                                                                className="opacity-75"
                                                                fill="currentColor"
                                                                d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z"
                                                            ></path>
                                                        </svg>
                                                        <span>Uploading...</span>
                                                    </div>
                                                ) : (
                                                    'Re-Upload'
                                                )
                                            }
                                        </button>
                                    </div>

                                </form>
                            </div>
                        )}

                        <p className="text-indigo-300 mt-1">
                            Consult Date:{" "}
                            <span className="font-semibold">{basicData.CONSULT_DT}</span>
                        </p>

                        <div className="p-2 sm:p-6 space-y-2 sm:space-y-6">
                            <h2 className="text-lg font-semibold text-teal-400">General</h2>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                                <DetailRow label="Plan" value={basicData.PLANNAME} />
                                <DetailRow label="Benefit" value={basicData.BENEFIT_HEAD} />
                                <DetailRow label="Status" value={basicData.STATUS_NAME} />
                                <DetailRow label="Status Date" value={basicData.STATUS_DATE} />
                                {
                                    basicData.BENEFIT_CODE === '102' &&
                                    <>
                                        <DetailRow label="Admission Date" value={basicData.ADMISSION_DATE} />
                                        <DetailRow label="Discharge Date" value={basicData.DISCHARGE_DATE} />
                                    </>
                                }
                                <DetailRow label="Diagnosis" value={basicData.DIAGNOSIS} />
                                <DetailRow label="Place" value={basicData.N_LOCATION} />
                                <DetailRow label="Claim Amount" value={basicData.CLAIM_AMOUNT} />
                                <DetailRow
                                    label="Approved Amount"
                                    value={basicData.APPROVEABLE_AMOUNT}
                                />
                                <DetailRow label="Remarks" value={basicData.REMARKS} />
                            </div>
                        </div>

                        {
                            Array.isArray(additionalDocumentData) && additionalDocumentData.length>0 &&

                            <div className="p-2 sm:p-6 space-y-2 sm:space-y-6">
                                <h2 className="text-lg font-semibold text-teal-400 mb-4">
                                    Additional Requirements
                                </h2>

                                <table className="w-full border-collapse overflow-x rounded-xl backdrop-blur-lg bg-slate-900/50">
                                    <thead>
                                        <tr className="text-cyan-300 text-sm bg-slate-800/60">
                                            <th className="p-2">#</th>
                                            <th className="p-2">Particulars</th>
                                            <th className="p-2">Date</th>
                                        </tr>
                                    </thead>

                                    <tbody >
                                        {additionalDocumentData.map((item, i) => (
                                            <tr
                                                key={i}
                                                className="text-slate-300 text-sm border-b border-slate-700/50 transition cursor-default text-center"
                                            >
                                                <td className="p-2">{i + 1}</td>
                                                <td className="p-2 text-left">{item.ADDITIONAL_DOCUMENT_LIST}</td>
                                                <td className="p-2">{item.STATUS_DATE_VIEW}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        }

                        {
                            (basicData.STATUS === 5 || basicData.STATUS === 6) &&
                            <div className='w-full my-5 flex items-center'>

                                <button
                                    className="px-8 py-2 bg-cyan-600 hover:bg-cyan-700 text-white font-semibold text-sm rounded-md shadow-md transition-all hover:scale-105"
                                    onClick={downloadReceiptPdf}
                                    type="button"
                                >
                                    {working ? (
                                        <div className="flex items-center justify-center gap-2">

                                            <svg
                                                className="animate-spin h-5 w-5 text-white"
                                                xmlns="http://www.w3.org/2000/svg"
                                                fill="none"
                                                viewBox="0 0 24 24"
                                            >
                                                <circle
                                                    className="opacity-25"
                                                    cx="12"
                                                    cy="12"
                                                    r="10"
                                                    stroke="currentColor"
                                                    strokeWidth="4"
                                                />

                                                <path
                                                    className="opacity-75"
                                                    fill="currentColor"
                                                    d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z"
                                                />
                                            </svg>

                                            <span>Downloading...</span>

                                        </div>
                                    ) : (
                                        "Download Settlement Receipt"
                                    )}
                                </button>
                            </div>
                        }

                        {
                            coverageData?.length > 0 &&

                            <div className="p-2 sm:p-6 space-y-2 sm:space-y-6">
                                <h2 className="text-lg font-semibold text-teal-400 mb-4">
                                    Coverage Breakdown
                                </h2>

                                <table className="w-full border-collapse overflow-x rounded-xl backdrop-blur-lg bg-slate-900/50">
                                    <thead>
                                        <tr className="text-cyan-300 text-sm bg-slate-800/60">
                                            <th className="p-2">Particulars</th>
                                            <th className="p-2">Description</th>
                                            <th className="p-2">Applied</th>
                                            <th className="p-2">Approvable</th>
                                        </tr>
                                    </thead>

                                    <tbody >
                                        {coverageData.map((item, i) => (
                                            <tr
                                                key={i}
                                                className="text-slate-300 text-sm border-b border-slate-700/50 transition cursor-pointer text-center"
                                            >
                                                <td className="p-2">{item.BILL_TYPE_DESCRIPTION}</td>
                                                <td className="p-2">{item.BILL_DESCRIPTION}</td>
                                                <td className="p-2">{item.SUBMITTED_BILL}</td>
                                                <td className="p-2">{item.APPROVEABLE_AMOUNT}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        }

                        <div className="p-2 sm:p-6 space-y-2 sm:space-y-6">
                            <h2 className="text-lg font-semibold text-teal-400">
                                Benefit Calculation
                            </h2>

                            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
                                <DetailRow label="Claimed" value={basicData.CLAIM_AMOUNT} />
                                <DetailRow label="Stamp" value={basicData.REV_STAMP} />
                                <DetailRow label="Gross" value={basicData.APPROVEABLE_AMOUNT} />
                                <DetailRow label="Net Payable" value={basicData.NET_AMOUNT} />
                            </div>
                        </div>

                        {
                            documentData?.length > 0 &&
                            <div className="p-2 sm:p-6 space-y-2 sm:space-y-6">
                                <h2 className="text-lg font-semibold text-teal-400">Documents</h2>

                                <div className='flex gap-2'>
                                    <span
                                        onClick={() => {
                                            setShowAll(true);
                                            setSelectedDoc(null);
                                        }}
                                        className="text-sm cursor-pointer hover:underline text-sky-500"
                                    >
                                        View All Images
                                    </span>

                                    <span
                                        onClick={() => {
                                            setShowAll(false);
                                            setSelectedDoc(null);
                                        }}
                                        className="text-sm cursor-pointer hover:underline text-pink-400"
                                    >
                                        Hide All Images
                                    </span>
                                </div>

                                {/* IMAGE PREVIEW SECTION */}
                                {(selectedDoc || showAll) && (
                                    <div className="mt-4 p-4 border border-teal-700 rounded-lg bg-gray-900 space-y-4">


                                        {/* VIEW ALL IMAGES */}
                                        {showAll && (
                                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                                                {documentData.map((doc, i) => (
                                                    <div
                                                        key={i}
                                                        className="border border-gray-700 rounded-lg p-3 bg-gray-800 space-y-2"
                                                    >
                                                        {/* Description inside image box */}
                                                        <div>
                                                            <p className="font-medium text-gray-300">{doc.DOC_DESCRIPTION}</p>
                                                            <p className="text-xs text-gray-400">Sl: {doc.SL}</p>
                                                        </div>

                                                        <img
                                                            src={baseURL + doc.FILNAME}
                                                            alt="Document"
                                                            className="rounded max-h-60 w-full object-cover"
                                                            onClick={() => {
                                                                setSelectedDoc(doc);
                                                                setShowFullImage(true);
                                                            }}
                                                        />
                                                    </div>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                )}

                            </div>
                        }

                    </div>

                </div>
            }
        </div>
    )
}

function DetailRow({ label, value }) {
    return (
        <div className="flex flex-col">
            <span className="text-gray-300 text-xs">{label}:</span>
            <span className="font-medium text-slate-400">{value || "-"}</span>
        </div>
    );
}
