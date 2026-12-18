/**
 * @NApiVersion 2.1
 * @NScriptType UserEventScript
 */
define(['N/record', 'N/runtime', 'N/search', 'N/https', 'N/url'], (record, runtime, search, https, url) => {

    const beforeLoad = (context) => {
        try {
            const form = context.form;
            const newRecord = context.newRecord;

          if (context.type === context.UserEventType.COPY) {
    newRecord.setValue({
        fieldId: 'custbody_sharepoint_file_links',
        value: ''
    });
}          
           

            const currentUser = runtime.getCurrentUser();
            const currentUserId = currentUser.id;
            const currentUserRole = currentUser.role;

            // No approvals preset - everyone with view access can view links
            const hasAccess = true;

            const scriptObj = runtime.getCurrentScript();
            const scriptId = scriptObj.getParameter({ name: 'custscript_suitelet_script_id' }) || 'customscript_hfc_sp_file_uploader_sl';
            const deploymentId = scriptObj.getParameter({ name: 'custscript_suitelet_deployment_id' }) || 'customdeploy_hfc_sp_file_uploader_sl';

            let suiteletUrl = '';
            try {
                suiteletUrl = url.resolveScript({ scriptId, deploymentId });
            } catch (err) {
                log.error('Error resolving Suitelet URL', err);
            }

            // 1) HTML Drag-and-Drop Widget (custbody_sharepoint_uploader)
            let htmlUploader = `<style>.sp-w{font-family:sans-serif;margin-top:10px;border:1px solid #dee2e6;border-radius:6px;background:#fff;overflow:hidden}.sp-h{font-weight:700;padding:12px;background:#f8f9fa;border-bottom:1px solid #dee2e6;color:#333;font-size:14px;display:flex;align-items:center;gap:8px}.sp-dz{border:2px dashed #3482f6;border-radius:6px;padding:20px;margin:12px;text-align:center;cursor:pointer;color:#495057;font-size:13px;background:#f9fbff;transition:all .2s}.sp-dz:hover{background:#f0f4ff;border-color:#2563eb}.sp-st{margin-top:8px;font-size:11px;color:#666;text-align:center}</style><div class="sp-w"><div class="sp-h"><svg width="16" height="16" viewBox="0 0 16 16" fill="none"><path d="M2 3C2 1.89543 2.89543 1 4 1H8.5L12 4.5V13C12 14.1046 11.1046 15 10 15H4C2.89543 15 2 14.1046 2 13V3Z" stroke="#495057" stroke-width="1.5"/><path d="M8 1V5H12" stroke="#495057" stroke-width="1.5"/></svg>SharePoint File Uploader</div>`;

            if (newRecord.id && suiteletUrl) {
                htmlUploader += `<div id="sp-dz" class="sp-dz">📁 Click or Drag & Drop Files to Upload directly to SharePoint</div><input type="file" id="sp-fi" multiple style="display:none"><div id="sp-st" class="sp-st"></div><script>(function(){var U='${suiteletUrl}',E=encodeURIComponent,dz=document.getElementById('sp-dz'),fi=document.getElementById('sp-fi'),st=document.getElementById('sp-st');if(dz&&fi){dz.onclick=function(){fi.click();};dz.ondragover=function(e){e.preventDefault();dz.style.background='#f0f4ff';dz.style.borderColor='#2563eb';};dz.ondragleave=function(){dz.style.background='#f9fbff';dz.style.borderColor='#3482f6';};dz.ondrop=function(e){e.preventDefault();dz.style.background='#f9fbff';dz.style.borderColor='#3482f6';go(e.dataTransfer.files);};fi.onchange=function(){go(fi.files);};}function gv(n){return typeof window[n]==='function'?window[n]():(window.parent&&typeof window.parent[n]==='function'?window.parent[n]():null);}async function safeJson(r){var t=await r.text();try{return JSON.parse(t);}catch(e){if(t.trim().indexOf('<')===0){var cleanText=t.replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim();throw new Error(cleanText?'NetSuite: '+cleanText.substring(0,150):'HTML Error ('+r.status+')');}throw new Error('Invalid response');}}async function go(fl){if(!fl||!fl.length)return;st.innerHTML='Uploading '+fl.length+' file(s)...';var ps=[];for(var i=0;i<fl.length;i++)ps.push(up(fl[i]));var rs=await Promise.all(ps),fs=rs.filter(Boolean);if(fs.length){st.innerHTML+='<br>Finalizing...';try{var r=await fetch(U,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'finalize',files:fs,recordId:gv('nlapiGetRecordId'),recordType:gv('nlapiGetRecordType')})}),d=await safeJson(r);if(!d.success)throw new Error(d.message);st.innerHTML+='<br>Done! Reloading...';setTimeout(function(){(window.parent||window).location.reload();},1000);}catch(err){st.innerHTML+='<br>Error: '+err.message;}}else{setTimeout(function(){(window.parent||window).location.reload();},1000);}}function up(file){return new Promise(function(res){var r=new FileReader();r.onload=function(e){var id=gv('nlapiGetRecordId'),type=gv('nlapiGetRecordType');fetch(U,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'prepare',fileName:file.name,recordId:id,recordType:type})}).then(safeJson).then(function(p){if(!p.success)throw new Error(p.message);return fetch(p.uploadUrl,{method:'PUT',body:e.target.result,headers:{'Authorization':'Bearer '+p.token,'Content-Type':'application/octet-stream','Accept':'application/json'}}).then(function(s){if(s.ok){return s.text().then(function(t){try{return JSON.parse(t);}catch(e){return {};}});}else{return s.text().then(function(t){try{var o=JSON.parse(t);return Promise.reject(o.error&&o.error.message?o.error.message:('Status '+s.status));}catch(e){return Promise.reject('Status '+s.status);}});}}).then(function(j){var fu=(j&&j.webUrl)?j.webUrl:null;if(!fu&&p.driveRootWebUrl){var pathStr=(p.folderPath||[]).map(function(s){return E(s.replace(/[~"#%&*:<>?/\\{|}]+/g,'_').replace(/[\.\s]+$/,''));}).join('/');fu=p.driveRootWebUrl+'/'+pathStr+'/'+E(p.newFileName);}st.innerHTML+='<br>✅ '+file.name;res({fileName:p.newFileName,fileUrl:fu,folderPath:p.folderPath});});}).catch(function(err){st.innerHTML+='<br>❌ '+file.name+': '+(err.message||err);res(null);});};r.readAsArrayBuffer(file);});}})();</script>`;
            } else if (!newRecord.id) {
                htmlUploader += `<div style="padding:15px;text-align:center;color:#888;font-size:13px;">⚠️ Uploader will be available once saved.</div>`;
            } else {
                htmlUploader += `<div style="padding:15px;text-align:center;color:#888;font-size:13px;">⚠️ Suitelet configuration is missing.</div>`;
            }
            // htmlUploader += `</div>`;

            // // Populate custbody_sharepoint_uploader
            // newRecord.setValue({
            //     fieldId: 'custbody_sharepoint_uploader',
            //     value: htmlUploader
            // });

            // 2) HTML Uploaded Files Table (custbody_sharepoint_uploaded_files)
          let htmlTable = `
    <style>
        .sp-sb {
            max-height: 220px;
            overflow-y: auto;
        }

        .sp-tbl {
            width: 100%;
            border-collapse: collapse;
            font-size: 13px;
        }

        .sp-tbl th {
            background: #f8f9fa;
            text-align: left;
            padding: 10px 12px;
            border-top: 1px solid #dee2e6;
            border-bottom: 2px solid #dee2e6;
            color: #495057;
            font-weight: 600;
            position: sticky;
            top: 0;
            z-index: 10;
        }

        .sp-tbl td {
            padding: 10px 12px;
            border-bottom: 1px solid #dee2e6;
            color: #212529;
        }

        .sp-tbl tr:hover {
            background: #f8f9fa;
        }

        .sp-tbl a {
            text-decoration: none;
            color: #007bff;
            font-weight: 500;
        }

        .sp-tbl a:hover {
            text-decoration: underline;
        }

        .sp-no-files {
            padding: 15px;
            text-align: center;
            color: #888;
            font-size: 13px;
            border-top: 1px solid #dee2e6;
        }
    </style>
`;

            const linksJson = newRecord.getValue({ fieldId: 'custbody_sharepoint_file_links' });
            log.audit('beforeLoad Run', { recordId: newRecord.id, recordType: newRecord.type, mode: context.type, linksJson: linksJson });
            let links = [];
            if (linksJson) {
                try {
                    links = JSON.parse(linksJson);
                    if (!Array.isArray(links)) links = [];
                } catch (e) {
                    log.error('Error parsing links JSON', e);
                }
            }

            if (links.length > 0) {
                links.sort((a, b) => {
                    const dateA = new Date(a.datetime), dateB = new Date(b.datetime);
                    if (isNaN(dateA)) return 1;
                    if (isNaN(dateB)) return -1;
                    return dateB - dateA;
                });

                const uniqueLinksMap = new Map();
                links.forEach((item) => {
                    const key = item.filename ? item.filename.trim().toLowerCase() : (item.link ? item.link.trim().toLowerCase() : 'view_file');
                    if (!uniqueLinksMap.has(key)) uniqueLinksMap.set(key, item);
                });
                links = Array.from(uniqueLinksMap.values());

                htmlTable += `<div class="sp-sb"><table class="sp-tbl"><thead><tr><th style="width:30%;">Date Uploaded</th><th>File Name</th></tr></thead><tbody>`;

                links.forEach((item) => {
                    const fileDisplay = hasAccess
                        ? `<a href="${item.link}" target="_blank">${item.filename || 'View File'}</a>`
                        : `<span>${item.filename || 'View File'} (Access Restricted)</span>`;

                    htmlTable += `
                        <tr>
                            <td>${item.datetime || 'N/A'}</td>
                            <td>${fileDisplay}</td>
                        </tr>
                    `;
                });

                htmlTable += `</tbody></table></div>`;
            } else {
                htmlTable += `<div class="sp-no-files">No files uploaded to SharePoint yet.</div>`;
            }
            // Combine the uploader and uploaded files into one panel.
htmlUploader += htmlTable;
htmlUploader += `</div>`;

newRecord.setValue({
    fieldId: 'custbody_sharepoint_uploader',
    value: htmlUploader
});

// Clear the old separate display field.
newRecord.setValue({
    fieldId: 'custbody_sharepoint_uploaded_files',
    value: ''
});


        } catch (e) {
            log.error('beforeLoad error', e);
        }
    };

    const afterSubmit = (context) => {
        try {
            const { newRecord, type } = context;
            if (type !== context.UserEventType.CREATE && type !== context.UserEventType.EDIT && type !== context.UserEventType.COPY) return;

            const recordId = newRecord.id;
            const recordType = newRecord.type;
            log.debug('afterSubmit triggered', { recordId, recordType, type });

            // Detach native transaction files after creation, including copies.
            if (type === context.UserEventType.CREATE) {
                const fileIds = new Set();
                search.create({
                    type: 'transaction',
                    filters: [['internalid', 'anyof', recordId], 'AND', ['file.internalid', 'noneof', '@NONE@']],
                    columns: [search.createColumn({ name: 'internalid', join: 'file' })]
                }).run().each(result => {
                    const fileId = result.getValue({ name: 'internalid', join: 'file' });
                    if (fileId) fileIds.add(fileId);
                    return true;
                });

                fileIds.forEach(fileId => {
                    try {
                        record.detach({
                            record: { type: 'file', id: fileId },
                            from: { type: recordType, id: recordId }
                        });
                        log.audit('Native attachment removed', { recordId, fileId });
                    } catch (err) {
                        log.error('Error removing native attachment', { recordId, fileId, error: err.message });
                    }
                });

                // Do not upload the detached native files to SharePoint.
                return;
            }

            const fileDetails = [];
            const seenKeys = {};
            if (recordType === 'expensereport') {
                const expensereportSearchObj = search.create({
                    type: "expensereport",
                    settings: [{ "name": "consolidationtype", "value": "ACCTTYPE" }],
                    filters: [["type", "anyof", "ExpRept"], "AND", ["internalid", "anyof", recordId], "AND", ["mainline", "is", "F"]],
                    columns: [search.createColumn({ name: "internalid", join: "lineFile" }), search.createColumn({ name: "refnumber", label: "Reference Number" })]
                });
                expensereportSearchObj.run().each(result => {
                    const fileId = result.getValue({ name: 'internalid', join: 'lineFile' });
                    const refNumber = result.getValue({ name: 'refnumber' }) || '';
                    if (fileId) {
                        const key = fileId + '_' + refNumber;
                        if (!seenKeys[key]) {
                            seenKeys[key] = true;
                            fileDetails.push({ id: fileId, refNumber: refNumber });
                        }
                    }
                    return true;
                });
            } else {
                const transactionSearch = search.create({
                    type: 'transaction',
                    filters: [['internalid', 'anyof', recordId], 'AND', ['file.internalid', 'noneof', '@NONE@']],
                    columns: [search.createColumn({ name: 'internalid', join: 'file' })]
                });
                transactionSearch.run().each(result => {
                    const fileId = result.getValue({ name: 'internalid', join: 'file' });
                    if (fileId) {
                        const key = fileId + '_';
                        if (!seenKeys[key]) {
                            seenKeys[key] = true;
                            fileDetails.push({ id: fileId, refNumber: '' });
                        }
                    }
                    return true;
                });
            }

            log.debug('Attached files found', fileDetails);
            if (fileDetails.length === 0) return;

            const scriptObj = runtime.getCurrentScript();
            const scriptId = scriptObj.getParameter({ name: 'custscript_suitelet_script_id' }) || 'customscript_hfc_sp_file_uploader_sl';
            const deploymentId = scriptObj.getParameter({ name: 'custscript_suitelet_deployment_id' }) || 'customdeploy_hfc_sp_file_uploader_sl';

            log.debug('Sending upload request to Suitelet', { scriptId, deploymentId, count: fileDetails.length });

            const response = https.requestSuitelet({
                scriptId: scriptId,
                deploymentId: deploymentId,
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action: 'upload', recordId: recordId, recordType: recordType, fileIds: fileDetails })
            });

            log.debug('Suitelet response', { code: response.code, body: response.body });

            if (response.code === 200) {
                const resData = JSON.parse(response.body);
                if (resData.success && resData.uploadedFiles && resData.uploadedFiles.length > 0) {
                    updateSpFilesLink(recordId, recordType, resData.uploadedFiles, newRecord);
                }
            }
        } catch (e) {
            log.error('Error in afterSubmit', e);
        }
    };

    const updateSpFilesLink = (recordId, recordType, newFiles, newRecord) => {
        try {
            const existingValue = newRecord.getValue({ fieldId: 'custbody_sharepoint_file_links' }) || '[]';
            let linksArray = [];
            try {
                linksArray = JSON.parse(existingValue);
                if (!Array.isArray(linksArray)) linksArray = [];
            } catch (e) {
                linksArray = [];
            }

            newFiles.forEach(f => {
                const existingIndex = linksArray.findIndex(item => item.filename && f.fileName && item.filename.trim().toLowerCase() === f.fileName.trim().toLowerCase());
                if (existingIndex !== -1) {
                    linksArray[existingIndex] = { datetime: new Date().toLocaleString(), filename: f.fileName, link: f.fileUrl };
                } else {
                    linksArray.push({ datetime: new Date().toLocaleString(), filename: f.fileName, link: f.fileUrl });
                }
            });

            log.debug('UE: Submitting field update for custbody_sharepoint_file_links', {
                recordId: recordId,
                recordType: recordType,
                existingValue: existingValue,
                newFilesToAppend: newFiles,
                finalJsonToSave: JSON.stringify(linksArray)
            });

            record.submitFields({
                type: recordType,
                id: recordId,
                values: { 'custbody_sharepoint_file_links': JSON.stringify(linksArray) },
                options: { enableSourcing: false, ignoreMandatoryFields: true }
            });

            log.debug('UE: SubmitFields Complete for custbody_sharepoint_file_links', { recordId });
        } catch (err) {
            log.error('Error updating sp files link field', err);
        }
    };

    return { beforeLoad, afterSubmit };
});
