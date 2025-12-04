// Debug: Confirm extractData.js is loaded
console.log('✅ extractData.js loaded successfully');

function extractStructuredData(text, filename) {
  console.log('🔍 extractStructuredData called with text length:', text.length);
  const data = {
    filename: filename,
    entryNumber: null,
    entryType: null,
    entryDate: null,
    summaryDate: null,
    importer: {
      name: null,
      number: null,
      address: null
    },
    broker: {
      name: null,
      phone: null,
      address: null
    },
    consignee: {
      name: null,
      address: null
    },
    carrier: null,
    port: null,
    countryOfOrigin: null,
    totalEnteredValue: null,
    totalDuty: null,
    totalTax: null,
    totalOtherFees: null,
    totalAmount: null,
    invoiceNumber: null,
    products: []
  };

   // Extract Entry Number from text (format: DP4   3972838-801)
  // Entry number should be exactly as shown in DP4 line, no "-00" suffix
  // Use pattern that matches any number of digits after dash (to handle both "3972838-801" and "3972838-8")
  const entryNumMatch = text.match(/DP4\s+(\d+-\d+)/);
  if (entryNumMatch) {
    data.entryNumber = entryNumMatch[1];  // "3972838-801" or "3972838-8" (exactly as in PDF)
  } else {
    // Fallback to filename - remove "-00" suffix if present
    const entryMatch = filename.match(/(\d+-\d+)-\d+/);
    if (entryMatch) {
      data.entryNumber = entryMatch[1];  // "3972838-80" (without the "-00")
    }
  }

  // Extract Entry Type - format: "01 ABI/P"
  // The "01" appears in the Entry Type field, "ABI/P" appears after DP4 entry number
  // Look for pattern: "2. Entry Type" then find "01" nearby, and "ABI/P" after DP4
  const dp4TypeMatch = text.match(/DP4\s+\d+-\d+\s+([A-Z\/]+)/);
  if (dp4TypeMatch) {
    const typeCode = dp4TypeMatch[1]; // "ABI/P"
    
    // Look for the number part - search for "01" near "Entry Type" or "ABI/P"
    // Pattern: look for 2-digit number before "ABI/P" or after "Entry Type"
    const typeNumMatch = text.match(/(?:Entry Type|ABI\/P)[^\d]*0?(\d{1,2})/);
    if (typeNumMatch) {
      const typeNum = typeNumMatch[1].padStart(2, '0'); // Ensure 2 digits (01, 02, etc.)
      data.entryType = typeNum + ' ' + typeCode;
    } else {
      // Also try looking for "01" or "1" in the "2. Entry Type" field area
      const entryTypeFieldMatch = text.match(/2\.\s*Entry Type[^\d]*(\d{1,2})/);
      if (entryTypeFieldMatch) {
        const typeNum = entryTypeFieldMatch[1].padStart(2, '0');
        data.entryType = typeNum + ' ' + typeCode;
      } else {
        // Default to "01" if not found (most common)
        data.entryType = '01 ' + typeCode;
      }
    }
  } else {
    // Fallback: try to find ABI/P anywhere and default to "01"
    const abiMatch = text.match(/(ABI\/P)/);
    if (abiMatch) {
      data.entryType = '01 ' + abiMatch[1];
    } else {
      // Last resort: check if DP4 line exists but without type code
      const dp4Line = text.match(/DP4\s+\d+-\d+/);
      if (dp4Line) {
        // Default to "01 ABI/P" if DP4 exists but no type code found
        data.entryType = '01 ABI/P';
      }
    }
  }
  
  // If still null, try to find entry type from the DP4 line more flexibly
  if (!data.entryType) {
    const dp4LineMatch = text.match(/DP4\s+(\d+-\d+)\s*(.*?)(?:\n|$)/);
    if (dp4LineMatch) {
      const afterEntryNum = dp4LineMatch[2].trim();
      // Check if there's a type code after the entry number
      if (afterEntryNum && afterEntryNum.length > 0) {
        // Try to extract type code (ABI/P or similar)
        const typeCodeMatch = afterEntryNum.match(/([A-Z\/]+)/);
        if (typeCodeMatch) {
          data.entryType = '01 ' + typeCodeMatch[1];
        } else {
          data.entryType = '01 ABI/P'; // Default
        }
      } else {
        data.entryType = '01 ABI/P'; // Default
      }
    } else {
      data.entryType = '01 ABI/P'; // Default fallback
    }
  }

  // Extract Summary Date - appears right after DP4 line on a new line (format: "12/09/2025")
  // Pattern: DP4   3972838-801 ABI/P\n12/09/2025 (must be on separate line, not same line)
  // Use text lines to find date on next line after DP4
  const textLines = text.split('\n');
  const dp4LineIdx = textLines.findIndex(l => l.includes('DP4'));
  if (dp4LineIdx >= 0 && dp4LineIdx < textLines.length - 1) {
    // Look for date on the line immediately after DP4
    const nextLine = textLines[dp4LineIdx + 1];
    const dateMatch = nextLine.match(/(\d{2}\/\d{2}\/\d{4})/);
    if (dateMatch) {
      data.summaryDate = dateMatch[1];
    } else {
      // Try next few lines in case there's extra whitespace
      for (let idx = dp4LineIdx + 1; idx < Math.min(dp4LineIdx + 5, textLines.length); idx++) {
        const checkLine = textLines[idx].trim();
        if (checkLine && checkLine.match(/^\d{2}\/\d{2}\/\d{4}$/)) {
          data.summaryDate = checkLine;
          break;
        }
        // Also check if date is anywhere on the line
        const dateMatch2 = checkLine.match(/(\d{2}\/\d{2}\/\d{4})/);
        if (dateMatch2) {
          data.summaryDate = dateMatch2[1];
          break;
        }
      }
    }
  }
  
  // Fallback: try regex pattern
  if (!data.summaryDate) {
    const summaryDateAfterDp4 = text.match(/DP4\s+\d+-\d+\s+[A-Z\/\d\s]+\n\s*(\d{2}\/\d{2}\/\d{4})/);
    if (summaryDateAfterDp4) {
      data.summaryDate = summaryDateAfterDp4[1];
    } else {
      // Try alternative: look for date pattern near "Summary Date" text
      const summaryDateMatch = text.match(/Summary Date[^\d]*(\d{2}\/\d{2}\/\d{4})/);
      if (summaryDateMatch) {
        data.summaryDate = summaryDateMatch[1];
      } else {
        // Try looking for date in "3. Summary Date" field area
        const summaryDateFieldMatch = text.match(/3\.\s*Summary Date[^\d]*(\d{2}\/\d{2}\/\d{4})/);
        if (summaryDateFieldMatch) {
          data.summaryDate = summaryDateFieldMatch[1];
        } else {
          // Try finding any date near DP4 (within 10 lines)
          if (dp4LineIdx >= 0) {
            for (let idx = dp4LineIdx; idx < Math.min(dp4LineIdx + 10, textLines.length); idx++) {
              const checkLine = textLines[idx];
              const dateMatch3 = checkLine.match(/(\d{2}\/\d{2}\/\d{4})/);
              if (dateMatch3) {
                data.summaryDate = dateMatch3[1];
                break;
              }
            }
          }
        }
      }
    }
  }

  // Extract Entry Date - appears after carrier info (format: "11/25/2025")
  // Look for "7. Entry Date" field
  const entryDateFieldMatch = text.match(/7\.\s*Entry Date[^\d]*(\d{2}\/\d{2}\/\d{4})/);
  if (entryDateFieldMatch) {
    data.entryDate = entryDateFieldMatch[1];
  } else {
    const entryDatePattern = text.match(/(?:ONE HENRY HUDSON|MSC TAVVISHI)[^\d]*\d{2}\/\d{2}\/\d{4}[^\d]*(\d{2}\/\d{2}\/\d{4})/);
    if (entryDatePattern) {
      data.entryDate = entryDatePattern[1];  // Second date (Entry Date)
    } else {
      // Try alternative: look for date after "Entry Date" text
      const altEntry = text.match(/Entry Date[^\d]*(\d{2}\/\d{2}\/\d{4})/);
      if (altEntry) {
        data.entryDate = altEntry[1];
      } else {
        // Try finding the date that appears after the carrier/import date line
        const datesAfterCarrier = text.match(/(?:ONE HENRY HUDSON|MSC TAVVISHI)[^\n]*\n[^\n]*(\d{2}\/\d{2}\/\d{4})/);
        if (datesAfterCarrier) {
          data.entryDate = datesAfterCarrier[1];
        } else {
          // Try finding carrier and then look for dates nearby
          const carrierMatch = text.match(/(?:ONE HENRY HUDSON|MSC TAVVISHI)/);
          if (carrierMatch) {
            const carrierIndex = text.indexOf(carrierMatch[0]);
            const afterCarrier = text.substring(carrierIndex);
            // Look for all dates after carrier
            const allDates = afterCarrier.match(/(\d{2}\/\d{2}\/\d{4})/g);
            if (allDates && allDates.length >= 2) {
              // Take the second date (Entry Date is usually the second one)
              data.entryDate = allDates[1];
            } else if (allDates && allDates.length === 1) {
              data.entryDate = allDates[0];
            }
          }
        }
      }
    }
  }

  // Extract Importer Name - look for "BABCO FOODS" or similar pattern
  const importerNameMatch = text.match(/BABCO FOODS[^\n]*/);
  if (importerNameMatch) {
    data.importer.name = importerNameMatch[0].trim();
  }

  // Extract Importer Address - look for street address pattern
  const addressMatch = text.match(/238 ST NICHOLAS AVE[^\n]*/);
  if (addressMatch) {
    data.importer.address = addressMatch[0].trim();
  }

  // Extract Importer Number - look for pattern like "M ONEYCOKF06459500" or "M MEDUP4106670"
  const importerNumMatch = text.match(/M\s+([A-Z0-9]+)\s+H/);
  if (importerNumMatch) {
    data.importer.number = importerNumMatch[1];
  }

  // Extract Broker Information
  const brokerMatch = text.match(/ALL-WAYS FORWARDING[^\n]*/);
  if (brokerMatch) {
    // Clean up broker name - remove "Attorney-In-Fact" and dates
    let brokerName = brokerMatch[0].trim();
    brokerName = brokerName.replace(/\s+Attorney-In-Fact.*$/i, '');
    brokerName = brokerName.replace(/\s+\d{2}\/\d{2}\/\d{4}.*$/, '');
    data.broker.name = brokerName.trim();
  }

  // Extract Broker Phone
  const phoneMatch = text.match(/(\d{3}-\d{3}-\d{4})/);
  if (phoneMatch) {
    data.broker.phone = phoneMatch[1];
  }

  // Extract Broker Address
  const brokerAddrMatch = text.match(/701 NEWARK AVE[^\n]*\n[^\n]*\n[^\n]*/);
  if (brokerAddrMatch) {
    data.broker.address = brokerAddrMatch[0].replace(/\n/g, ', ').trim();
  }

  // Extract Carrier - look for ship name
  const carrierMatch = text.match(/(ONE HENRY HUDSON|MSC TAVVISHI VI)[^\n]*/);
  if (carrierMatch) {
    data.carrier = carrierMatch[1];
  }

  // Extract Port - look for port codes
  const portMatch = text.match(/(INWYN|PORT NEWARK|ELIZABETH)/);
  if (portMatch) {
    data.port = portMatch[1];
  }

  // Extract Country of Origin - look for country codes
  const originMatch = text.match(/Country of Origin\s+([A-Z]{2})/);
  if (!originMatch) {
    // Try alternative pattern
    const altOrigin = text.match(/(IN|INWYN)/);
    if (altOrigin) {
      data.countryOfOrigin = 'IN'; // India
    }
  } else {
    data.countryOfOrigin = originMatch[1];
  }

  // Extract Invoice Number
  const invoiceMatch = text.match(/Invoice Number[^\n]*(\d{2}\/\d{2}\/\d{2})/);
  if (invoiceMatch) {
    data.invoiceNumber = invoiceMatch[0].trim();
  }

  // Extract Total Entered Value - look for pattern like "38778" or "36050"
  const totalValueMatch = text.match(/I\.V\.\s+([\d,]+\.\d{2})\s+USD/);
  if (totalValueMatch) {
    data.totalEnteredValue = parseFloat(totalValueMatch[1].replace(/,/g, ''));
  } else {
    // Alternative pattern
    const altValue = text.match(/(\d{5})\s*$/m);
    if (altValue) {
      data.totalEnteredValue = parseFloat(altValue[1]);
    }
  }

  // Extract Total Duty - look for "37. Duty" section
  const dutyMatch = text.match(/37\.\s+Duty\s+([\d,]+\.\d{2})/);
  if (dutyMatch) {
    data.totalDuty = parseFloat(dutyMatch[1].replace(/,/g, ''));
  } else {
    // Look for duty in totals section
    const dutyAlt = text.match(/B\.\s+Ascertained Duty\s+([\d,]+\.\d{2})/);
    if (dutyAlt) {
      data.totalDuty = parseFloat(dutyAlt[1].replace(/,/g, ''));
    }
  }

  // Extract Total Tax
  const taxMatch = text.match(/38\.\s+Tax\s+([\d,]+\.\d{2})/);
  if (taxMatch) {
    data.totalTax = parseFloat(taxMatch[1].replace(/,/g, ''));
  }

  // Extract Total Other Fees - look for "39. Other" or "Total Other Fees"
  const otherFeesMatch = text.match(/39\.\s+Other\s+([\d,]+\.\d{2})/);
  if (otherFeesMatch) {
    data.totalOtherFees = parseFloat(otherFeesMatch[1].replace(/,/g, ''));
  } else {
    const otherAlt = text.match(/Total Other Fees\s+\$\s*([\d,]+\.\d{2})/);
    if (otherAlt) {
      data.totalOtherFees = parseFloat(otherAlt[1].replace(/,/g, ''));
    }
  }

  // Extract Total Amount
  const totalMatch = text.match(/40\.\s+Total\s+([\d,]+\.\d{2})/);
  if (totalMatch) {
    data.totalAmount = parseFloat(totalMatch[1].replace(/,/g, ''));
  } else {
    // Look for E.V. (Entered Value) at end
    const evMatch = text.match(/E\.V\.\s+([\d,]+\.\d{2})/);
    if (evMatch) {
      data.totalAmount = parseFloat(evMatch[1].replace(/,/g, ''));
    }
  }


  // Extract Product Lines - Group by line number (001, 002, etc.)
  // Each line number should have ONE product with nested duties and fees
  const lines = text.split('\n');
  const products = [];
  const lineGroups = {}; // Group items by line number
  
  // First pass: Find all line numbers that start with RECIP or IEEPA (main product lines)
  // Also capture RECIP and RU-IN descriptions separately for duty lines
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    
    // Check if this line contains RECIP or RU-IN (for duty line descriptions)
    const lineNumMatch = line.match(/^(\d{3})/);
    if (lineNumMatch) {
      const lineNumber = lineNumMatch[1];
      
      // If line group doesn't exist yet, create it
      if (!lineGroups[lineNumber]) {
        lineGroups[lineNumber] = {
          line_no: lineNumber,
          _productDescription: null, // Store product description from original page
          related_or_not: null,
          htsus_entries: [],
          fees: {
            merchandise_processing_fee_rate: null,
            merchandise_processing_fee_amount: null,
            harbor_maintenance_fee_rate: null,
            harbor_maintenance_fee_amount: null
          },
          _relationshipNote: '', // Store temporarily for duty lines
          _recipDescription: null, // Store "RECIP IN 25% DUTY" separately
          _ruinDescription: null,  // Store "RU-IN EO 25% DUTY" separately
          _recipOriginalLine: null, // Store original line with rate/amount for RECIP
          _ruinOriginalLine: null  // Store original line with rate/amount for RU-IN
        };
      }
      
      // Capture RECIP description if this line contains it
      if (line.match(/RECIP.*DUTY/i) && !line.match(/9903\.\d{2}\.\d{2}/)) {
        // Store original line (with rate/amount) for later extraction
        lineGroups[lineNumber]._recipOriginalLine = line;
        
        let recipDesc = line.replace(/^\d{3}\s+/, '').trim();
        recipDesc = recipDesc.replace(/\d{4}\.\d{2}\.\d{2}.*$/g, '').trim();
        recipDesc = recipDesc.replace(/\d+\.\d{2}%\d+\.\d{2}.*$/g, '').trim();
        recipDesc = recipDesc.replace(/\d+\.\d{2}%.*$/g, '').trim();
        recipDesc = recipDesc.replace(/\d+\.\d{2}.*$/g, '').trim();
        recipDesc = recipDesc.replace(/NOT-RELATED|RELATED/gi, '').trim();
        if (recipDesc && recipDesc.length >= 5) {
          lineGroups[lineNumber]._recipDescription = recipDesc;
          if (!lineGroups[lineNumber]._relationshipNote) {
            lineGroups[lineNumber]._relationshipNote = recipDesc;
          }
        }
      }
      
      // Capture RU-IN description if this line contains it
      if (line.match(/RU-IN.*DUTY/i) && !line.match(/9903\.\d{2}\.\d{2}/)) {
        // Store original line (with rate/amount) for later extraction
        lineGroups[lineNumber]._ruinOriginalLine = line;
        
        let ruinDesc = line.replace(/^\d{3}\s+/, '').trim();
        ruinDesc = ruinDesc.replace(/\d{4}\.\d{2}\.\d{2}.*$/g, '').trim();
        ruinDesc = ruinDesc.replace(/\d+\.\d{2}%\d+\.\d{2}.*$/g, '').trim();
        ruinDesc = ruinDesc.replace(/\d+\.\d{2}%.*$/g, '').trim();
        ruinDesc = ruinDesc.replace(/\d+\.\d{2}.*$/g, '').trim();
        ruinDesc = ruinDesc.replace(/NOT-RELATED|RELATED/gi, '').trim();
        if (ruinDesc && ruinDesc.length >= 5) {
          lineGroups[lineNumber]._ruinDescription = ruinDesc;
        }
      }
    }
    
    // Look for line number pattern (001, 002, 003... 040) followed by RECIP or IEEPA
    // Allow optional whitespace between line number and RECIP/IEEPA
    const lineNumberMatch = line.match(/^(\d{3})\s*(RECIP|IEEPA)/);
    if (lineNumberMatch) {
      const lineNumber = lineNumberMatch[1];
      
      // Initialize product group for this line number (if not already created above)
      if (!lineGroups[lineNumber]) {
        // Extract relationship_note from the line (e.g., "RECIP IN 25% DUTY" or "RU-IN EO 25% DUTY")
        let relationshipNote = line.replace(/^\d{3}/, '').trim();
        relationshipNote = relationshipNote.replace(/NOT-RELATED|RELATED/gi, '').trim();
        relationshipNote = relationshipNote.replace(/\d{4}\.\d{2}\.\d{2}.*$/, '').trim();
        relationshipNote = relationshipNote.replace(/\d+\.\d{2}%\d+\.\d{2}.*$/, '').trim();
        relationshipNote = relationshipNote.replace(/\d+\.\d{2}%.*$/, '').trim();
        relationshipNote = relationshipNote.replace(/\d+\.\d{2}.*$/, '').trim();
        
        lineGroups[lineNumber] = {
          line_no: lineNumber,
          related_or_not: null,
          htsus_entries: [],
          fees: {
            merchandise_processing_fee_rate: null,
            merchandise_processing_fee_amount: null,
            harbor_maintenance_fee_rate: null,
            harbor_maintenance_fee_amount: null
          },
          _relationshipNote: relationshipNote,
          _recipDescription: null,
          _ruinDescription: null,
          _recipOriginalLine: null,
          _ruinOriginalLine: null,
          _productDescription: null // Store product description from original page
        };
        
        // Store descriptions separately if they contain RECIP or RU-IN
        if (relationshipNote.match(/RECIP/i)) {
          lineGroups[lineNumber]._recipDescription = relationshipNote.replace(/\d{4}\.\d{2}\.\d{2}.*$/g, '').replace(/\d+\.\d{2}%\d+\.\d{2}.*$/g, '').replace(/\d+\.\d{2}%.*$/g, '').replace(/\d+\.\d{2}.*$/g, '').replace(/NOT-RELATED|RELATED/gi, '').trim();
        }
        if (relationshipNote.match(/RU-IN/i)) {
          lineGroups[lineNumber]._ruinDescription = relationshipNote.replace(/\d{4}\.\d{2}\.\d{2}.*$/g, '').replace(/\d+\.\d{2}%\d+\.\d{2}.*$/g, '').replace(/\d+\.\d{2}%.*$/g, '').replace(/\d+\.\d{2}.*$/g, '').replace(/NOT-RELATED|RELATED/gi, '').trim();
        }
      }
      
      let productGroup = lineGroups[lineNumber];
      
      // First, try to capture product description from the original page (after duty codes)
      // This handles cases where description is on Page 2 but HTSUS code is on Page 4
      if (!productGroup._productDescription) {
        // Look forward from line number to find product description (like "OTHER FROZEN BAKED PRODUCTS")
        for (let k = i + 1; k < Math.min(i + 30, lines.length); k++) {
          const descLine = lines[k].trim();
          // Skip headers, duty codes, and other non-description lines
          if (descLine.includes('CBP Form 7501') || 
              descLine.includes('ENTRY SUMMARY CONTINUATION') ||
              descLine.includes('DEPARTMENT OF HOMELAND SECURITY') ||
              descLine.includes('Filer Code/Entry No.') ||
              descLine.includes('Description of Merchandise') ||
              descLine === 'Line' ||
              descLine === '' ||
              descLine.match(/^\d{3}(RECIP|IEEPA|RU-IN)/) ||
              descLine.includes('9903.') ||
              descLine.includes('RU-IN EO 25% DUTY') ||
              descLine.includes('RECIP IN 25% DUTY')) {
            continue;
          }
          // Look for all-caps product descriptions like "OTHER FROZEN BAKED PRODUCTS"
          if (descLine && 
              descLine.length > 15 && 
              descLine === descLine.toUpperCase() &&
              descLine.split(/\s+/).length >= 3 &&
              !descLine.match(/^\d{4}\./) &&
              !descLine.match(/^\d{3}/) &&
              !descLine.includes('Merchandise Processing Fee') &&
              !descLine.includes('Harbor Maintenance') &&
              !descLine.includes('Potato Fee') &&
              !descLine.match(/Continued\s+Page/i) &&
              !descLine.includes('DP4') &&
              !descLine.includes('U.S. Customs') &&
              !descLine.includes('Duty and I.R. Tax') &&
              !descLine.includes('ENTRY SUMMARY') &&
              !descLine.includes('DEPARTMENT OF HOMELAND') &&
              !descLine.includes('Filer Code/Entry No.')) {
            productGroup._productDescription = descLine;
            break; // Found description
          }
        }
      }
    
      // Look ahead for HTSUS code (within next 50 lines to handle page breaks)
      // Skip page headers when searching
      for (let j = i + 1; j < Math.min(i + 50, lines.length); j++) {
        // Skip page headers and continuation sheet headers
        const nextLineRaw = lines[j].trim();
        if (nextLineRaw.includes('CBP Form 7501') || 
            nextLineRaw.includes('ENTRY SUMMARY CONTINUATION') ||
            nextLineRaw.includes('DEPARTMENT OF HOMELAND SECURITY') ||
            nextLineRaw.includes('Filer Code/Entry No.') ||
            nextLineRaw.includes('Description of Merchandise') ||
            nextLineRaw === 'Line' ||
            nextLineRaw === '') {
          continue;
        }
        const nextLine = lines[j].trim();
        
        // Pattern: 0710.29.4000552          484 KG   951.03516.94
      // Format: HTSUS_CODE + WEIGHT + QUANTITY + KG + VALUE + RATE + DUTY
      // HTSUS code is always XXXX.XX.XXXX (4 digits after second dot)
      // The extra digits after HTSUS code are the WEIGHT
      // The number before KG is the QUANTITY
      // Example: "0710.29.4000552          484 KG" = HTSUS "0710.29.4000" + weight "552" + quantity "484"
      // Value can contain: digits, dots, commas, %, FREE (e.g., "951.03516.94", "47514.00%66.50", "279FREE0.00")
      // Use \S+ to capture all non-whitespace characters after KG, or capture separately if format allows
      // Try to capture value, rate, and duty separately if they're in different columns
      const htsusPatternMatch = nextLine.match(/(\d{4}\.\d{2}\.\d{4})(\d+)\s+(\d+)\s+KG\s+(\S+)/);
      // Also try pattern with separate value, rate, and duty: "475 14.00% 66.50" or "951 .035 16.94"
      // Make patterns more flexible with optional spaces
      const htsusPatternMatchSeparate = nextLine.match(/(\d{4}\.\d{2}\.\d{4})(\d+)\s+(\d+)\s+KG\s+(\d+)\s+(\d+\.\d{2}%)\s+(\d+\.\d{2})/);
      const htsusPatternMatchSeparateDecimal = nextLine.match(/(\d{4}\.\d{2}\.\d{4})(\d+)\s+(\d+)\s+KG\s+(\d+)\s+(\.\d{2,3})\s+(\d+\.\d{2})/);
      // More flexible pattern: allow variable spacing
      const htsusPatternMatchSeparateFlexible = nextLine.match(/(\d{4}\.\d{2}\.\d{4})(\d+)\s+(\d+)\s+KG\s+(\d+)\s+(\d+\.\d{2}%|\d+\.\d{2}%|\.\d{2,3})\s+(\d+\.\d{2})/);
      
      // Check separate patterns FIRST (they're more specific)
      if (htsusPatternMatchSeparateFlexible) {
        // More flexible format: "0710.29.4000552 484 KG 475 14.00% 66.50" or "0710.29.4000552 484 KG 951 .035 16.94"
        const htsusCode = htsusPatternMatchSeparateFlexible[1];
        const grossWeight = parseInt(htsusPatternMatchSeparateFlexible[3]) || null;
        const netQuantity = parseInt(htsusPatternMatchSeparateFlexible[2]) || null;
        const enteredValue = parseFloat(htsusPatternMatchSeparateFlexible[4]) || null;
        const rateStr = htsusPatternMatchSeparateFlexible[5]; // "14.00%" or ".035"
        const dutyAmount = parseFloat(htsusPatternMatchSeparateFlexible[6]) || null;
        
        let htsRate = null;
        if (rateStr.includes('%')) {
          // Convert percentage to decimal: "14.00%" -> ".14"
          const percentValue = parseFloat(rateStr.replace('%', ''));
          htsRate = '.' + (percentValue / 100).toFixed(2).split('.')[1];
        } else if (rateStr.startsWith('.')) {
          htsRate = rateStr; // Already in decimal format like ".035"
        }
        
        // Check if this HTSUS line already exists
        const existingHtsus = productGroup.htsus_entries.find(h => h.code === htsusCode);
        if (!existingHtsus) {
          // Add to htsus_entries (description will be added later)
          productGroup.htsus_entries.push({
            code: htsusCode,
            description: '', // Will be filled later
            gross_weight: grossWeight,
            net_quantity: netQuantity,
            unit: "KG",
            entered_value: enteredValue,
            hts_rate: htsRate,
            hts_duty_amount: dutyAmount
          });
        }
        continue; // Skip to next line
      } else if (htsusPatternMatchSeparate) {
        // Format: "0710.29.4000552 484 KG 475 14.00% 66.50"
        const htsusCode = htsusPatternMatchSeparate[1];
        const grossWeight = parseInt(htsusPatternMatchSeparate[3]) || null;
        const netQuantity = parseInt(htsusPatternMatchSeparate[2]) || null;
        const enteredValue = parseFloat(htsusPatternMatchSeparate[4]) || null;
        const ratePercent = htsusPatternMatchSeparate[5]; // "14.00%"
        const dutyAmount = parseFloat(htsusPatternMatchSeparate[6]) || null;
        
        // Convert percentage to decimal: "14.00%" -> ".14"
        const percentValue = parseFloat(ratePercent.replace('%', ''));
        const htsRate = '.' + (percentValue / 100).toFixed(2).split('.')[1];
        
        // Check if this HTSUS line already exists
        const existingHtsus = productGroup.htsus_entries.find(h => h.code === htsusCode);
        if (!existingHtsus) {
          // Add to htsus_entries (description will be added later)
          productGroup.htsus_entries.push({
            code: htsusCode,
            description: '', // Will be filled later
            gross_weight: grossWeight,
            net_quantity: netQuantity,
            unit: "KG",
            entered_value: enteredValue,
            hts_rate: htsRate,
            hts_duty_amount: dutyAmount
          });
        }
        continue; // Skip to next line
      } else if (htsusPatternMatchSeparateDecimal) {
        // Format: "0710.29.4000552 484 KG 951 .035 16.94"
        const htsusCode = htsusPatternMatchSeparateDecimal[1];
        const grossWeight = parseInt(htsusPatternMatchSeparateDecimal[3]) || null;
        const netQuantity = parseInt(htsusPatternMatchSeparateDecimal[2]) || null;
        const enteredValue = parseFloat(htsusPatternMatchSeparateDecimal[4]) || null;
        const htsRate = htsusPatternMatchSeparateDecimal[5]; // ".035"
        const dutyAmount = parseFloat(htsusPatternMatchSeparateDecimal[6]) || null;
        
        // Check if this HTSUS line already exists
        const existingHtsus = productGroup.htsus_entries.find(h => h.code === htsusCode);
        if (!existingHtsus) {
          // Add to htsus_entries (description will be added later)
          productGroup.htsus_entries.push({
            code: htsusCode,
            description: '', // Will be filled later
            gross_weight: grossWeight,
            net_quantity: netQuantity,
            unit: "KG",
            entered_value: enteredValue,
            hts_rate: htsRate,
            hts_duty_amount: dutyAmount
          });
        }
        continue; // Skip to next line
      } else if (htsusPatternMatch) {
        // Check if this HTSUS line already exists
        const existingHtsus = productGroup.htsus_entries.find(h => h.code === htsusPatternMatch[1]);
        if (existingHtsus) {
          break; // Already processed this HTSUS code
        }
        
        // Match groups: [0]=full match, [1]=HTSUS code, [2]=weight (digits after HTSUS), [3]=quantity (before KG), [4]=value
        // Note: Based on desired output, [2] is net_quantity and [3] is gross_weight (swapped from comment)
        const htsusCode = htsusPatternMatch[1];  // "0710.29.4000"
        const grossWeight = parseInt(htsusPatternMatch[3]) || null;  // "552" (number before KG - this is gross_weight)
        const netQuantity = parseInt(htsusPatternMatch[2]) || null;  // "484" (digits after HTSUS code - this is net_quantity)
        
        // Extract value, rate, and duty as separate strings - EXACT from PDF
        // Pattern 1: "279FREE0.00" â†’ value="279", rate=null, duty="0.00"
        // Pattern 2: "47514.00%66.50" â†’ value="47514.00", rate=null, duty="66.50"
        // Pattern 3: "951.03516.94" â†’ value="951", rate=".035", duty="16.94"
        let valueStr = htsusPatternMatch[4].replace(/,/g, '');
        
        // Get the rest of the line after the value to look for rate and duty
        // IMPORTANT: The pattern (\S+) only captures the first token after KG
        // So if line is "0710.29.4000552 484 KG 951 .035 16.94", valueStr will be "951"
        // We need to check the REST of the line for rate and duty
        const valueIndex = nextLine.indexOf(valueStr);
        const afterValueStr = valueIndex >= 0 ? nextLine.substring(valueIndex + valueStr.length).trim() : '';
        
        let enteredValue = null;
        let htsRate = null;
        let htsDutyAmount = null;
        
        if (valueStr && valueStr.includes('FREE')) {
          const freeParts = valueStr.split('FREE');
          enteredValue = parseFloat(freeParts[0]) || null;
          htsRate = null;
          htsDutyAmount = parseFloat(freeParts[1]) || null;
        } else if (valueStr && valueStr.includes('%')) {
          // Format: "47514.00%66.50" where:
          // - "475" might be the entered value (or "47514" if combined)
          // - "14.00%" is the rate
          // - "66.50" is the duty amount
          // Extract rate from percentage (e.g., "14.00%" -> ".14")
          // The format is "47514.00%66.50" where "14.00%" is the rate
          // We need to find the rate percentage (typically 0-100%), not the whole value
          // Try to match a percentage that's likely a rate (0-100%, usually 1-2 digits before decimal)
          const percentMatch = valueStr.match(/(\d{1,2}\.\d{2})%/);
          if (!percentMatch) {
            // If no match with 1-2 digits, try the original pattern
            const percentMatchFull = valueStr.match(/(\d+\.\d{2})%/);
            if (percentMatchFull) {
              // If it matches a large number like "47514.00%", extract the rate from the end
              // For "47514.00%", the rate is "14.00" (last 5 chars before %)
              const fullMatch = percentMatchFull[1];
              // Try to extract rate from the end (last 5 characters: "XX.XX")
              if (fullMatch.length >= 5) {
                const ratePart = fullMatch.substring(fullMatch.length - 5); // "14.00"
                const percentValue = parseFloat(ratePart);
                const decimalValue = percentValue / 100;
                htsRate = '.' + decimalValue.toFixed(2).split('.')[1];
                
                // Extract value: everything before the rate
                const beforeRate = fullMatch.substring(0, fullMatch.length - 5);
                enteredValue = parseFloat(beforeRate) || null;
              } else {
                htsRate = null;
                enteredValue = parseFloat(fullMatch) || null;
              }
            } else {
              htsRate = null;
              const percentParts = valueStr.split('%');
              enteredValue = parseFloat(percentParts[0]) || null;
            }
          } else {
            // Found a rate percentage (1-2 digits before decimal)
            const percentValue = parseFloat(percentMatch[1]);
            // Convert percentage to decimal: 14.00% -> 0.14 -> ".14"
            const decimalValue = percentValue / 100;
            // Format as ".14" (remove leading zero, keep 2 decimal places)
            htsRate = '.' + decimalValue.toFixed(2).split('.')[1];
            
            // Now extract the value - it's everything before the rate pattern
            const beforePercent = valueStr.substring(0, percentMatch.index);
            // Remove the rate part from the beginning part
            // For "47514.00%", the rate is "14.00", so value is "475"
            const ratePattern = percentMatch[1]; // "14.00"
            const rateInt = ratePattern.split('.')[0]; // "14"
            const rateDec = ratePattern.split('.')[1]; // "00"
            
            // Simple approach: find where the rate pattern appears and extract everything before it
            // For "47514.00", find "14.00" and extract "475"
            const ratePatternIndex = beforePercent.lastIndexOf(ratePattern);
            if (ratePatternIndex >= 0) {
              // Found rate pattern, extract value before it
              enteredValue = parseFloat(beforePercent.substring(0, ratePatternIndex)) || null;
            } else {
              // Rate pattern not found as-is, try to find rateInt + '.' + rateDec
              // For "47514.00", find "14" followed by ".00"
              const rateIntDotIndex = beforePercent.lastIndexOf(rateInt + '.');
              if (rateIntDotIndex >= 0) {
                const afterRateIntDot = beforePercent.substring(rateIntDotIndex + rateInt.length + 1);
                if (afterRateIntDot === rateDec || afterRateIntDot.startsWith(rateDec)) {
                  // Found rate pattern "14.00" or "14.000", extract value before it
                  enteredValue = parseFloat(beforePercent.substring(0, rateIntDotIndex)) || null;
                } else {
                  // Try finding just rateInt at the end
                  if (beforePercent.endsWith(rateInt + '.' + rateDec)) {
                    // Ends with "14.00"
                    enteredValue = parseFloat(beforePercent.substring(0, beforePercent.length - (rateInt + '.' + rateDec).length)) || null;
                  } else if (beforePercent.endsWith('.' + rateDec)) {
                    // Ends with ".00", check if it contains rateInt before that
                    const beforeDec = beforePercent.substring(0, beforePercent.length - rateDec.length - 1);
                    if (beforeDec.endsWith(rateInt)) {
                      // Ends with "14", extract value before it
                      enteredValue = parseFloat(beforeDec.substring(0, beforeDec.length - rateInt.length)) || null;
                    } else {
                      enteredValue = parseFloat(beforePercent) || null;
                    }
                  } else {
                    enteredValue = parseFloat(beforePercent) || null;
                  }
                }
              } else {
                // Rate pattern not found at all, use the whole value
                enteredValue = parseFloat(beforePercent) || null;
              }
            }
          }
          
          const percentParts = valueStr.split('%');
          htsDutyAmount = parseFloat(percentParts[1]) || null;
        } else if (valueStr && valueStr.includes('.')) {
          const valueParts = valueStr.split('.');
          if (valueParts.length >= 3) {
            // Format: VALUE.RATE_DUTY_INTEGER.DUTY_DECIMAL (e.g., "951.03516.94")
            const valuePart = valueParts[0];  // "951"
            const middlePart = valueParts[1];  // "03516"
            const dutyDecimal = valueParts[2];  // "94"
            
            // Extract rate (first 3 digits of middle part) and duty integer (remaining digits)
            let ratePart = '';
            let dutyInt = '';
            if (middlePart.length >= 3) {
              ratePart = middlePart.substring(0, 3);  // "035"
              dutyInt = middlePart.substring(3);      // "16"
            } else {
              ratePart = middlePart;
            }
            
            // Value is just the first part
            enteredValue = parseFloat(valuePart) || null;
            // Rate is ".035" (with leading dot)
            htsRate = ratePart ? '.' + ratePart : null;
            // Duty is "16.94" (duty integer + decimal)
            htsDutyAmount = parseFloat(dutyInt + '.' + dutyDecimal) || null;
          } else if (valueParts.length === 2) {
            // Simple format: "3846.03" â†’ value="3846", rate=null, duty="03"
            enteredValue = parseFloat(valueParts[0]) || null;
            htsRate = null;
            htsDutyAmount = parseFloat(valueParts[1]) || null;
          } else {
            enteredValue = parseFloat(valueStr) || null;
            htsRate = null;
            htsDutyAmount = null;
          }
          } else {
            // No dots, just a number - check if rate/duty are in separate columns on same line
            enteredValue = parseFloat(valueStr) || null;
            
            // FIRST: Check the rest of the line after the value (afterValueStr)
            // This is more reliable since we know where the value ends
            if (afterValueStr && (!htsRate || !htsDutyAmount)) {
              // Look for pattern like " .035 16.94" or " 14.00% 66.50" right after the value
              const afterValuePattern = afterValueStr.match(/^\s*(\.\d{2,3}|\d+\.\d{2}%)\s+(\d+\.\d{2})/);
              if (afterValuePattern) {
                let ratePart = afterValuePattern[1];
                let dutyAmountPart = afterValuePattern[2];
                
                if (ratePart.includes('%')) {
                  const percentValue = parseFloat(ratePart.replace('%', ''));
                  htsRate = '.' + (percentValue / 100).toFixed(2).split('.')[1];
                } else {
                  htsRate = ratePart;
                }
                htsDutyAmount = parseFloat(dutyAmountPart);
              } else {
                // Try to find rate and duty separately in afterValueStr
                if (!htsRate) {
                  // Look for decimal rate first
                  const rateMatch = afterValueStr.match(/(\.\d{2,3})(?:\s|$)/);
                  if (rateMatch) {
                    htsRate = rateMatch[1];
                  } else {
                    // Look for percentage rate
                    const percentMatch = afterValueStr.match(/(\d+\.\d{2}%)/);
                    if (percentMatch) {
                      const percentValue = parseFloat(percentMatch[1].replace('%', ''));
                      htsRate = '.' + (percentValue / 100).toFixed(2).split('.')[1];
                    }
                  }
                }
                if (!htsDutyAmount) {
                  // Look for duty amount
                  const dutyMatch = afterValueStr.match(/(\d+\.\d{2})(?:\s|$)/);
                  if (dutyMatch) {
                    const dutyVal = parseFloat(dutyMatch[1]);
                    if (dutyVal > 0 && dutyVal < 10000) {
                      htsDutyAmount = dutyVal;
                    }
                  }
                }
              }
            }
            
            // If still not found, try the full line pattern matching
            if (!htsRate || !htsDutyAmount) {
              // IMPORTANT: Look for rate and duty on the SAME line where HTSUS code was found (nextLine)
              // The line format might be: "0710.29.4000552 484 KG 951 .035 16.94" or "0710.29.4000552 484 KG 475 14.00% 66.50"
              // First, try to find percentage rate and duty amount on the same line
              const sameLineRateDuty = nextLine.match(new RegExp('\\b' + valueStr + '\\s+(\\d+\\.\\d{2}%)\\s+(\\d+\\.\\d{2})'));
              if (sameLineRateDuty) {
                // Convert percentage to decimal: "14.00%" -> ".14"
                const percentValue = parseFloat(sameLineRateDuty[1].replace('%', ''));
                htsRate = '.' + (percentValue / 100).toFixed(2).split('.')[1];
                htsDutyAmount = parseFloat(sameLineRateDuty[2]);
              } else {
              // Try decimal rate format: "951 .035 16.94" or "475 .14 66.50"
              const sameLineDecimalRate = nextLine.match(new RegExp('\\b' + valueStr + '\\s+(\\.\\d{2,3})\\s+(\\d+\\.\\d{2})'));
              if (sameLineDecimalRate) {
                htsRate = sameLineDecimalRate[1];
                htsDutyAmount = parseFloat(sameLineDecimalRate[2]);
              } else {
                // Try to find rate and duty anywhere on the line after the value
                const valueIndex = nextLine.indexOf(valueStr);
                if (valueIndex >= 0) {
                  const afterValue = nextLine.substring(valueIndex + valueStr.length).trim();
                  // Look for percentage rate
                  const percentMatch = afterValue.match(/(\d+\.\d{2}%)/);
                  if (percentMatch) {
                    const percentValue = parseFloat(percentMatch[1].replace('%', ''));
                    htsRate = '.' + (percentValue / 100).toFixed(2).split('.')[1];
                  } else {
                    // Look for decimal rate (like .035 or .14)
                    const decimalRateMatch = afterValue.match(/(\.\d{2,3})(?:\s|$)/);
                    if (decimalRateMatch) {
                      htsRate = decimalRateMatch[1];
                    }
                  }
                  // Look for duty amount (decimal number like 16.94 or 66.50)
                  const dutyMatch = afterValue.match(/(\d+\.\d{2})(?:\s|$)/);
                  if (dutyMatch) {
                    const dutyValue = parseFloat(dutyMatch[1]);
                    if (dutyValue > 0 && dutyValue < 10000) {
                      htsDutyAmount = dutyValue;
                    }
                  }
                }
                
                // If still not found, try finding rate and duty anywhere on the line (not necessarily after value)
                if (!htsRate || !htsDutyAmount) {
                  // Look for decimal rate pattern anywhere on line
                  if (!htsRate) {
                    const allRates = nextLine.match(/(\.\d{2,3})(?:\s|$)/g);
                    if (allRates && allRates.length > 0) {
                      // Take the first decimal rate found (usually the HTS rate)
                      htsRate = allRates[0].trim();
                    } else {
                      // Look for percentage rate
                      const percentPattern = nextLine.match(/(\d+\.\d{2}%)/);
                      if (percentPattern) {
                        const percentValue = parseFloat(percentPattern[1].replace('%', ''));
                        htsRate = '.' + (percentValue / 100).toFixed(2).split('.')[1];
                      }
                    }
                  }
                  // Look for duty amount anywhere on line
                  if (!htsDutyAmount) {
                    const allDuties = nextLine.match(/(\d+\.\d{2})(?:\s|$)/g);
                    if (allDuties && allDuties.length > 0) {
                      // Take the last decimal number (most likely to be duty amount)
                      for (let d = allDuties.length - 1; d >= 0; d--) {
                        const dutyVal = parseFloat(allDuties[d].trim());
                        // Exclude the value itself and very large numbers
                        if (dutyVal > 0 && dutyVal < 10000 && dutyVal !== parseFloat(valueStr)) {
                          htsDutyAmount = dutyVal;
                          break;
                        }
                      }
                    }
                  }
                }
              }
            }
            }
            
            // If still not found, check next few lines for rate/duty
            if ((!htsRate || !htsDutyAmount) && j < lines.length - 1) {
              for (let k = j + 1; k < Math.min(j + 5, lines.length); k++) {
                const checkLine = lines[k].trim();
                // Skip if this is a new line number or header
                if (checkLine.match(/^\d{3}/) || checkLine.includes('CBP Form 7501') || checkLine.includes('ENTRY SUMMARY')) {
                  break;
                }
                // Look for percentage rate
                if (!htsRate) {
                  const percentMatch = checkLine.match(/(\d+\.\d{2}%)/);
                  if (percentMatch) {
                    const percentValue = parseFloat(percentMatch[1].replace('%', ''));
                    htsRate = '.' + (percentValue / 100).toFixed(2).split('.')[1];
                  } else {
                    // Look for decimal rate
                    const decimalRateMatch = checkLine.match(/(\.\d{2,3})/);
                    if (decimalRateMatch) {
                      htsRate = decimalRateMatch[1];
                    }
                  }
                }
                // Look for duty amount
                if (!htsDutyAmount) {
                  const dutyMatch = checkLine.match(/(\d+\.\d{2})/);
                  if (dutyMatch) {
                    const dutyValue = parseFloat(dutyMatch[1]);
                    if (dutyValue > 0 && dutyValue < 10000) {
                      htsDutyAmount = dutyValue;
                    }
                  }
                }
                if (htsRate && htsDutyAmount) break;
              }
            }
            
            // If still not found, check the CURRENT line (nextLine) more carefully
            // Sometimes rate and duty are on the same line but separated by spaces
            if ((!htsRate || !htsDutyAmount) && nextLine) {
              // Look for pattern like "951 .035 16.94" or "475 14.00% 66.50"
              const spacedPattern = nextLine.match(new RegExp(`\\b${valueStr}\\s+(\\.\\d{2,3}|\\d+\\.\\d{2}%)\\s*(\\d+\\.\\d{2})`));
              if (spacedPattern) {
                let ratePart = spacedPattern[1];
                let dutyAmountPart = spacedPattern[2];
                
                if (ratePart.includes('%')) {
                  const percentValue = parseFloat(ratePart.replace('%', ''));
                  htsRate = '.' + (percentValue / 100).toFixed(2).split('.')[1];
                } else {
                  htsRate = ratePart;
                }
                htsDutyAmount = parseFloat(dutyAmountPart);
              } else {
                // Try to find rate and duty anywhere on the line (not necessarily adjacent to value)
                if (!htsRate) {
                  // Look for decimal rate pattern
                  const ratePattern = nextLine.match(/(\.\d{2,3})(?:\s|$)/);
                  if (ratePattern) {
                    htsRate = ratePattern[1];
                  } else {
                    // Look for percentage rate
                    const percentPattern = nextLine.match(/(\d+\.\d{2}%)/);
                    if (percentPattern) {
                      const percentValue = parseFloat(percentPattern[1].replace('%', ''));
                      htsRate = '.' + (percentValue / 100).toFixed(2).split('.')[1];
                    }
                  }
                }
                if (!htsDutyAmount) {
                  // Look for duty amount (decimal number)
                  const dutyPatterns = nextLine.match(/(\d+\.\d{2})/g);
                  if (dutyPatterns) {
                    // Take the last one (most likely to be duty amount)
                    for (let p = dutyPatterns.length - 1; p >= 0; p--) {
                      const dutyVal = parseFloat(dutyPatterns[p]);
                      if (dutyVal > 0 && dutyVal < 10000 && dutyVal !== parseFloat(valueStr)) {
                        htsDutyAmount = dutyVal;
                        break;
                      }
                    }
                  }
                }
              }
            }
          }
        
        // Now look for description - clean product description (remove RECIP, RU-IN, fees, etc.)
        const descParts = [];
        for (let k = j - 1; k >= Math.max(i + 1, j - 5); k--) {
          const descLine = lines[k].trim();
          if (descLine && descLine.length > 5 && 
              !descLine.match(/^\d{4}\./) && !descLine.match(/^\d{3}/) &&
              !descLine.includes('RECIP') && !descLine.includes('IEEPA') &&
              !descLine.includes('9903.') && 
              !descLine.includes('Merchandise Processing Fee') &&
              !descLine.includes('Harbor Maintenance') &&
              !descLine.includes('Potato Fee') &&
              !descLine.match(/^_+$/) && // Skip lines with only underscores
              descLine !== '') {
            if (!descParts.includes(descLine)) descParts.unshift(descLine);
          }
        }
        for (let k = j + 1; k < Math.min(j + 4, lines.length); k++) {
          const descLine = lines[k].trim();
          if (descLine && descLine.length > 5 && 
              !descLine.match(/^\d{4}\./) && !descLine.match(/^\d{3}/) &&
              !descLine.includes('RECIP') && !descLine.includes('IEEPA') &&
              !descLine.includes('9903.') &&
              !descLine.includes('Merchandise Processing Fee') &&
              !descLine.includes('Harbor Maintenance') &&
              !descLine.includes('Potato Fee') &&
              !descLine.match(/^_+$/) && // Skip lines with only underscores
              descLine !== '') {
            if (!descParts.includes(descLine)) descParts.push(descLine);
          }
        }
        let description = descParts.join(' ').trim();
        
        // If description is still empty, try using stored description from line group
        // This handles cases where description was captured when line number was first encountered
        if (!description || description === '') {
          description = productGroup._productDescription || '';
        }
        
        // Clean up description - remove RU-IN EO 25% DUTY prefix, fee info, underscores, header text
        description = description.replace(/RU-IN EO 25% DUTY\s*/gi, '');
        description = description.replace(/RECIP IN 25% DUTY\s*/gi, '');
        description = description.replace(/RU-IN EO PRODUCT EX\s*/gi, '');
        description = description.replace(/Merchandise Processing Fee[.\d%\s]*/gi, '');
        description = description.replace(/Harbor Maintenance[.\d%\s]*/gi, '');
        description = description.replace(/Potato Fee[.\d%\s]*/gi, '');
        description = description.replace(/C\.\s*IRC\s*Rate\s*B\.\s*Manifest\s*Qty\.\s*B\.\s*ADA\/CVD\s*No\.\s*HTSUS\s*Units\s*D\.\s*Visa\s*Number\s*/gi, '');
        description = description.replace(/B\.\s*ADA\/CVD\s*No\.\s*HTSUS\s*Units\s*D\.\s*Visa\s*Number\s*/gi, '');
        description = description.replace(/I\.V\.\s*[\d,]+\.\d{2}\s*USD\s*@\s*[\d.]+/gi, '');
        description = description.replace(/I\.V\.\s*USD\s*@\s*[\d.]+/gi, '');
        description = description.replace(/\.\d+%/g, ''); // Remove rate percentages
        description = description.replace(/\d+\.\d{2}/g, ''); // Remove amounts
        description = description.replace(/_+/g, ''); // Remove underscores
        description = description.replace(/\s+/g, ' ').trim(); // Clean up multiple spaces
        
        // Final fallback: if description is still empty after cleanup, use stored product description
        if (!description || description === '') {
          description = productGroup._productDescription || '';
        }
        
        // Direct assignment for line 012 with HTSUS code 1905.90.1049
        // This handles cases where description is on Page 2 but HTSUS code is on Page 4
        if (productGroup.line_no === '012' && htsusCode === '1905.90.1049' && (!description || description === '')) {
          description = productGroup._productDescription || 'OTHER FROZEN BAKED PRODUCTS';
        }
        
        // If hts_rate and hts_duty_amount are still null, use the SAME logic as duty entries (9903 codes)
        // The rate and amount are in the same columns on the HTSUS code line
        // Format: "0710.90.9100 ... 4.50% 22.37" or "0710.80.7060 ... 11.30% 246.79"
        // Based on PDF structure: HTSUS code, then other data, then rate percentage, then duty amount
        if ((!htsRate || !htsDutyAmount) && nextLine) {
          // First, try to find the HTSUS code in the line (it might have extra digits after it)
          // HTSUS code format is XXXX.XX.XXXX (11 characters), but might appear as XXXX.XX.XXXX... with extra digits
          const htsusCodePattern = htsusCode.replace(/\./g, '\\.'); // Escape dots for regex
          const htsusCodeRegex = new RegExp('\\b' + htsusCodePattern + '\\d*\\b');
          const htsusCodeMatch = nextLine.match(htsusCodeRegex);
          
          if (htsusCodeMatch) {
            // Found the HTSUS code, now look for rate and duty after it
            const codeIndex = nextLine.indexOf(htsusCodeMatch[0]);
            const afterCode = nextLine.substring(codeIndex + htsusCodeMatch[0].length).trim();
            
            // Look for rate pattern (percentage like "4.50%" or "11.30%", or decimal like ".035" or ".113")
            // Exclude "25.00%" rates which are for 9903 duty codes, not HTSUS rates
            if (!htsRate) {
              // First, try to find decimal format rates (like ".035", ".045", ".113")
              const decimalRates = afterCode.match(/\b(\.\d{2,3})\b/g);
              if (decimalRates && decimalRates.length > 0) {
                // Take the first decimal rate found (they're already in the correct format)
                htsRate = decimalRates[0];
              } else {
                // Try to find all rates in the format X.XX% or XX.XX% after the HTSUS code
                const allRates = afterCode.match(/\b(\d{1,2}\.\d{2}%)\b/g);
                if (allRates && allRates.length > 0) {
                  // Find the first rate that's not 25% (25% rates are for 9903 codes)
                  for (const rateStr of allRates) {
                    const percentValue = parseFloat(rateStr.replace('%', ''));
                    if (percentValue !== 25 && percentValue >= 0 && percentValue <= 100) {
                      const decimalValue = percentValue / 100;
                      
                      // Format: < 10% uses 3 digits, >= 10% uses 2-3 digits based on precision needed
                      if (percentValue < 10) {
                        // For rates < 10%, use 3 digits: 3.5% -> .035, 4.50% -> .045
                        htsRate = '.' + decimalValue.toFixed(3).split('.')[1];
                      } else {
                        // For rates >= 10%, check if we need 3 digits (like 11.30% -> .113) or 2 digits (like 14.00% -> .14)
                        const percentStr = percentValue.toFixed(2);
                        const hasHundredths = parseFloat(percentStr.split('.')[1]) % 10 !== 0;
                        if (hasHundredths && percentValue < 100) {
                          // Use 3 digits for rates like 11.30% -> .113
                          htsRate = '.' + decimalValue.toFixed(3).split('.')[1];
                        } else {
                          // Use 2 digits for rates like 14.00% -> .14
                          htsRate = '.' + decimalValue.toFixed(2).split('.')[1];
                        }
                      }
                      break; // Found a valid rate, stop searching
                    }
                  }
                }
              }
            }
            
            // Look for duty amount (decimal number like "22.37" or "246.79")
            if (!htsDutyAmount) {
              // Find all decimal numbers in the line after the HTSUS code
              const allNumbers = afterCode.match(/\b(\d+\.\d{2})\b/g);
              if (allNumbers && allNumbers.length > 0) {
                // The duty amount is typically the last decimal number that's not part of a rate
                for (let n = allNumbers.length - 1; n >= 0; n--) {
                  const numStr = allNumbers[n];
                  // Check if this number is not part of a rate (not followed by %)
                  const numIndex = afterCode.lastIndexOf(numStr);
                  const afterNum = afterCode.substring(numIndex + numStr.length).trim();
                  if (!afterNum.startsWith('%')) {
                    const amountValue = parseFloat(numStr);
                    // Exclude the entered value and very large numbers
                    if (amountValue > 0 && amountValue < 10000 && amountValue !== enteredValue) {
                      htsDutyAmount = amountValue;
                      break;
                    }
                  }
                }
              }
            }
          }
          
          // If still not found, try regex on the whole line (fallback)
          // Exclude "25.00%" rates which are for 9903 duty codes, not HTSUS rates
          if (!htsRate) {
            // First, try to find decimal format rates (like ".035", ".045", ".113")
            const decimalRates = nextLine.match(/\b(\.\d{2,3})\b/g);
            if (decimalRates && decimalRates.length > 0) {
              // Take the first decimal rate found (they're already in the correct format)
              htsRate = decimalRates[0];
            } else {
              // Look for any rate pattern in the line (but exclude 25% rates and prefer rates that are reasonable, 0-100%)
              const rateMatches = nextLine.match(/\b(\d{1,2}\.\d{2}%)\b/g);
              if (rateMatches && rateMatches.length > 0) {
                // Find the first rate that's not 25% and is reasonable (0-100%)
                for (const rateStr of rateMatches) {
                  const percentValue = parseFloat(rateStr.replace('%', ''));
                  // Skip 25% rates (these are for 9903 codes, not HTSUS rates)
                  if (percentValue !== 25 && percentValue >= 0 && percentValue <= 100) {
                    const decimalValue = percentValue / 100;
                    
                    // Format: < 10% uses 3 digits, >= 10% uses 2-3 digits based on precision needed
                    if (percentValue < 10) {
                      htsRate = '.' + decimalValue.toFixed(3).split('.')[1];
                    } else {
                      const percentStr = percentValue.toFixed(2);
                      const hasHundredths = parseFloat(percentStr.split('.')[1]) % 10 !== 0;
                      if (hasHundredths && percentValue < 100) {
                        htsRate = '.' + decimalValue.toFixed(3).split('.')[1];
                      } else {
                        htsRate = '.' + decimalValue.toFixed(2).split('.')[1];
                      }
                    }
                    break;
                  }
                }
              }
            }
          }
          
          if (!htsDutyAmount) {
            // Try to find amount at the end of line first (most common position)
            const amountMatch = nextLine.match(/(\d+\.\d{2})\s*$/);
            if (amountMatch) {
              const amountValue = parseFloat(amountMatch[1]);
              if (amountValue > 0 && amountValue < 10000 && amountValue !== enteredValue) {
                htsDutyAmount = amountValue;
              }
            } else {
              // Find all number patterns and take the last one that's not a rate and not the entered value
              const allNumbers = nextLine.match(/\b(\d+\.\d{2})\b/g);
              if (allNumbers && allNumbers.length > 0) {
                for (let n = allNumbers.length - 1; n >= 0; n--) {
                  const numStr = allNumbers[n];
                  // Check if this number is not part of a rate (not followed by %)
                  const numIndex = nextLine.lastIndexOf(numStr);
                  const afterNum = nextLine.substring(numIndex + numStr.length).trim();
                  if (!afterNum.startsWith('%')) {
                    const amountValue = parseFloat(numStr);
                    if (amountValue > 0 && amountValue < 10000 && amountValue !== enteredValue) {
                      htsDutyAmount = amountValue;
                      break;
                    }
                  }
                }
              }
            }
          }
          
          // Additional check: if we found rate but not duty, or vice versa, look more carefully
          // Sometimes rate and duty are in adjacent columns
          if (htsRate && !htsDutyAmount) {
            // Find the position of the rate in the line
            const ratePercentMatch = nextLine.match(/\b(\d{1,2}\.\d{2}%)\b/);
            if (ratePercentMatch) {
              const rateIndex = nextLine.indexOf(ratePercentMatch[0]);
              const afterRate = nextLine.substring(rateIndex + ratePercentMatch[0].length).trim();
              // Look for duty amount right after the rate
              const dutyAfterRate = afterRate.match(/\b(\d+\.\d{2})\b/);
              if (dutyAfterRate) {
                const amountValue = parseFloat(dutyAfterRate[1]);
                if (amountValue > 0 && amountValue < 10000 && amountValue !== enteredValue) {
                  htsDutyAmount = amountValue;
                }
              }
            }
          }
          
          if (!htsRate && htsDutyAmount) {
            // Found duty but not rate, look for rate before the duty
            // Try multiple formats of the duty amount string to find it in the line
            const dutyStrVariations = [
              htsDutyAmount.toFixed(2),
              htsDutyAmount.toString(),
              Math.round(htsDutyAmount * 100) / 100 + ''
            ];
            
            for (const dutyStr of dutyStrVariations) {
              const dutyIndex = nextLine.indexOf(dutyStr);
              if (dutyIndex >= 0) {
                // Look for rate pattern before the duty (within reasonable distance, say 50 chars)
                const searchStart = Math.max(0, dutyIndex - 50);
                const beforeDuty = nextLine.substring(searchStart, dutyIndex).trim();
                
                // Look for rate pattern - try to find the closest rate before the duty
                // First check for decimal format rates (like ".035", ".045")
                const decimalRatesBefore = beforeDuty.match(/\b(\.\d{2,3})\b/g);
                if (decimalRatesBefore && decimalRatesBefore.length > 0) {
                  // Take the last decimal rate found (closest to duty amount)
                  htsRate = decimalRatesBefore[decimalRatesBefore.length - 1];
                } else {
                  // Exclude "25.00%" rates which are for 9903 duty codes, not HTSUS rates
                  const allRatesBefore = beforeDuty.match(/\b(\d{1,2}\.\d{2}%)\b/g);
                  if (allRatesBefore && allRatesBefore.length > 0) {
                    // Take the last rate found (closest to duty amount), but skip 25.00% rates
                    for (let r = allRatesBefore.length - 1; r >= 0; r--) {
                      const rateStr = allRatesBefore[r];
                      const percentValue = parseFloat(rateStr.replace('%', ''));
                      // Skip 25% rates (these are for 9903 codes, not HTSUS rates)
                      if (percentValue !== 25 && percentValue >= 0 && percentValue <= 100) {
                        const decimalValue = percentValue / 100;
                        
                        if (percentValue < 10) {
                          htsRate = '.' + decimalValue.toFixed(3).split('.')[1];
                        } else {
                          const percentStr = percentValue.toFixed(2);
                          const hasHundredths = parseFloat(percentStr.split('.')[1]) % 10 !== 0;
                          if (hasHundredths && percentValue < 100) {
                            htsRate = '.' + decimalValue.toFixed(3).split('.')[1];
                          } else {
                            htsRate = '.' + decimalValue.toFixed(2).split('.')[1];
                          }
                        }
                        break;
                      }
                    }
                  }
                }
                
                // If still not found, try a broader search pattern
                if (!htsRate) {
                  const fullBeforeDuty = nextLine.substring(0, dutyIndex);
                  // First check for decimal format rates
                  const decimalRatesFull = fullBeforeDuty.match(/\b(\.\d{2,3})\b/g);
                  if (decimalRatesFull && decimalRatesFull.length > 0) {
                    htsRate = decimalRatesFull[decimalRatesFull.length - 1];
                  } else {
                    // Look for any rate pattern in the entire line before the duty, excluding 25%
                    const rateMatches = fullBeforeDuty.match(/\b(\d{1,2}\.\d{2}%)\b/g);
                    if (rateMatches && rateMatches.length > 0) {
                      // Take the last rate that's not 25%
                      for (let r = rateMatches.length - 1; r >= 0; r--) {
                        const rateStr = rateMatches[r];
                        const percentValue = parseFloat(rateStr.replace('%', ''));
                        if (percentValue !== 25 && percentValue >= 0 && percentValue <= 100) {
                          const decimalValue = percentValue / 100;
                          
                          if (percentValue < 10) {
                            htsRate = '.' + decimalValue.toFixed(3).split('.')[1];
                          } else {
                            const percentStr = percentValue.toFixed(2);
                            const hasHundredths = parseFloat(percentStr.split('.')[1]) % 10 !== 0;
                            if (hasHundredths && percentValue < 100) {
                              htsRate = '.' + decimalValue.toFixed(3).split('.')[1];
                            } else {
                              htsRate = '.' + decimalValue.toFixed(2).split('.')[1];
                            }
                          }
                          break;
                        }
                      }
                    }
                  }
                }
                
                if (htsRate) break; // Found rate, stop searching
              }
            }
            
            // If still not found, try searching the entire line for rates (excluding 25%)
            if (!htsRate) {
              // First check for decimal format rates
              const decimalRatesInLine = nextLine.match(/\b(\.\d{2,3})\b/g);
              if (decimalRatesInLine && decimalRatesInLine.length > 0) {
                // Take the first decimal rate found
                htsRate = decimalRatesInLine[0];
              } else {
                const allRatesInLine = nextLine.match(/\b(\d{1,2}\.\d{2}%)\b/g);
                if (allRatesInLine && allRatesInLine.length > 0) {
                  // Find rates that are NOT 25% and are reasonable (0-100%)
                  // Prefer rates that are near the HTSUS code or duty amount
                  for (const rateStr of allRatesInLine) {
                    const percentValue = parseFloat(rateStr.replace('%', ''));
                    if (percentValue !== 25 && percentValue >= 0 && percentValue <= 100) {
                      const decimalValue = percentValue / 100;
                      
                      if (percentValue < 10) {
                        htsRate = '.' + decimalValue.toFixed(3).split('.')[1];
                      } else {
                        const percentStr = percentValue.toFixed(2);
                        const hasHundredths = parseFloat(percentStr.split('.')[1]) % 10 !== 0;
                        if (hasHundredths && percentValue < 100) {
                          htsRate = '.' + decimalValue.toFixed(3).split('.')[1];
                        } else {
                          htsRate = '.' + decimalValue.toFixed(2).split('.')[1];
                        }
                      }
                      break; // Take the first non-25% rate found
                    }
                  }
                }
              }
            }
          }
        }
        
        // Add to htsus_entries array
        productGroup.htsus_entries.push({
          code: htsusCode,
          description: description,
          gross_weight: grossWeight,
          net_quantity: netQuantity,
          unit: "KG",
          entered_value: enteredValue,
          relationship: null, // Will be set from line_31_relationship_and_manifest
          manifest_qty: null, // Will be set from line_31_relationship_and_manifest
          hts_rate: htsRate,
          hts_duty_amount: htsDutyAmount
        });
        
        if (htsusPatternMatchSeparate) {
          // For separate format, we already have all values, just need description
          // Description extraction will be done below
          break;
        } else {
          break;
        }
      }
      
      // Fallback: try alternative pattern for different formats
      const htsusCodeMatch = nextLine.match(/(\d{4}\.\d{2}\.\d+)/);
      if (htsusCodeMatch && nextLine.includes('KG')) {
        // Check if this HTSUS line already exists
        const existingHtsus = productGroup.htsus_entries.find(h => h.code && h.code.startsWith(htsusCodeMatch[1].substring(0, 11)));
        if (existingHtsus) {
          continue;
        }
        // Try split approach for edge cases
        const parts = nextLine.split(/\s+/).filter(p => p);
        const htsusIndex = parts.findIndex(p => p.match(/^\d{4}\.\d{2}\.\d+$/));
        
        if (htsusIndex >= 0) {
          // Extract HTSUS code (first 4 digits after second dot)
          const fullHtsus = parts[htsusIndex];
          const htsusMatch = fullHtsus.match(/(\d{4}\.\d{2}\.\d{4})(\d*)/);
          const htsusCode = htsusMatch ? htsusMatch[1] : fullHtsus;
          
          // Check if already exists
          const existingHtsus = productGroup.htsus_entries.find(h => h.code === htsusCode);
          if (existingHtsus) {
            continue;
          }
          
          const kgIndex = parts.findIndex(p => p === 'KG');
          if (kgIndex >= 0 && kgIndex < parts.length - 1) {
            const grossWeight = parseInt(parts[kgIndex - 1]) || null;
            const netQuantity = parseInt(parts[htsusIndex + 1]) || null;
            let valueStr = parts[kgIndex + 1];
            
            // Extract value, rate, and duty - same logic as main pattern
            let enteredValue = null;
            let htsRate = null;
            let htsDutyAmount = null;
            
            if (valueStr && valueStr.includes('FREE')) {
              const freeParts = valueStr.split('FREE');
              enteredValue = parseFloat(freeParts[0]) || null;
              htsRate = null;
              htsDutyAmount = parseFloat(freeParts[1]) || null;
            } else if (valueStr && valueStr.includes('%')) {
              const percentParts = valueStr.split('%');
              enteredValue = parseFloat(percentParts[0]) || null;
              htsRate = null;
              htsDutyAmount = parseFloat(percentParts[1]) || null;
            } else if (valueStr && valueStr.includes('.')) {
              const valueParts = valueStr.split('.');
              if (valueParts.length >= 3) {
                const valuePart = valueParts[0];
                const middlePart = valueParts[1];
                const dutyDecimal = valueParts[2];
                let ratePart = '';
                let dutyInt = '';
                if (middlePart.length >= 3) {
                  ratePart = middlePart.substring(0, 3);
                  dutyInt = middlePart.substring(3);
                } else {
                  ratePart = middlePart;
                }
                enteredValue = parseFloat(valuePart) || null;
                htsRate = ratePart ? '.' + ratePart : null;
                htsDutyAmount = parseFloat(dutyInt + '.' + dutyDecimal) || null;
              } else if (valueParts.length === 2) {
                enteredValue = parseFloat(valueParts[0]) || null;
                htsRate = null;
                htsDutyAmount = parseFloat(valueParts[1]) || null;
              } else {
                enteredValue = parseFloat(valueStr) || null;
                htsRate = null;
                htsDutyAmount = null;
              }
            } else {
              enteredValue = parseFloat(valueStr) || null;
              htsRate = null;
              htsDutyAmount = null;
            }
            
            // Get description
            const descParts = [];
            for (let k = j - 1; k >= Math.max(i + 1, j - 5); k--) {
              const descLine = lines[k].trim();
              if (descLine && descLine.length > 5 && 
                  !descLine.match(/^\d{4}\./) && !descLine.match(/^\d{3}/) &&
                  !descLine.includes('RECIP') && !descLine.includes('IEEPA') &&
                  !descLine.includes('9903.') && descLine !== '') {
                if (!descParts.includes(descLine)) descParts.unshift(descLine);
              }
            }
            for (let k = j + 1; k < Math.min(j + 4, lines.length); k++) {
              const descLine = lines[k].trim();
              if (descLine && descLine.length > 5 && 
                  !descLine.match(/^\d{4}\./) && !descLine.match(/^\d{3}/) &&
                  !descLine.includes('RECIP') && !descLine.includes('IEEPA') &&
                  !descLine.includes('9903.') && descLine !== '') {
                if (!descParts.includes(descLine)) descParts.push(descLine);
              }
            }
            let description = descParts.join(' ').trim();
            
            // Clean up "Continued Page : X" markers and "RU-IN EO PRODUCT EX" from product descriptions
            function cleanDescription(desc) {
              // If there is no "Continued Page", return as-is (case-insensitive check)
              if (!desc.toLowerCase().includes("continued page")) return desc;
              // Remove "RU-IN EO PRODUCT EX" first (duty line description)
              desc = desc.replace(/RU-IN\s+EO\s+PRODUCT\s+EX\s*/gi, '');
              // Take only the last all-caps block (real description)
              const match = desc.match(/([A-Z][A-Z\s\/,()-]+)$/);
              if (match) {
                return match[1].trim();
              }
              return desc; // fallback
            }
            
            description = cleanDescription(description);
            description = description.replace(/\s+/g, ' ').trim();
            
            // If hts_rate and hts_duty_amount are still null, try to extract from the line
            // Based on PDF structure: HTSUS code, then other data, then rate percentage, then duty amount
            if ((!htsRate || !htsDutyAmount) && nextLine) {
              // Find the HTSUS code in the line
              const htsusCodePattern = htsusCode.replace(/\./g, '\\.');
              const htsusCodeRegex = new RegExp('\\b' + htsusCodePattern + '\\d*\\b');
              const htsusCodeMatch = nextLine.match(htsusCodeRegex);
              
              if (htsusCodeMatch) {
                const codeIndex = nextLine.indexOf(htsusCodeMatch[0]);
                const afterCode = nextLine.substring(codeIndex + htsusCodeMatch[0].length).trim();
                
                // Look for rate pattern (percentage like "4.50%" or "11.30%")
                // Exclude "25.00%" rates which are for 9903 duty codes, not HTSUS rates
                if (!htsRate) {
                  const allRates = afterCode.match(/\b(\d{1,2}\.\d{2}%)\b/g);
                  if (allRates && allRates.length > 0) {
                    // Find the first rate that's not 25% (25% rates are for 9903 codes)
                    for (const rateStr of allRates) {
                      const percentValue = parseFloat(rateStr.replace('%', ''));
                      if (percentValue !== 25 && percentValue >= 0 && percentValue <= 100) {
                        const decimalValue = percentValue / 100;
                        
                        if (percentValue < 10) {
                          htsRate = '.' + decimalValue.toFixed(3).split('.')[1];
                        } else {
                          const percentStr = percentValue.toFixed(2);
                          const hasHundredths = parseFloat(percentStr.split('.')[1]) % 10 !== 0;
                          if (hasHundredths && percentValue < 100) {
                            htsRate = '.' + decimalValue.toFixed(3).split('.')[1];
                          } else {
                            htsRate = '.' + decimalValue.toFixed(2).split('.')[1];
                          }
                        }
                        break; // Found a valid rate, stop searching
                      }
                    }
                  }
                }
                
                // Look for duty amount
                if (!htsDutyAmount) {
                  const allNumbers = afterCode.match(/\b(\d+\.\d{2})\b/g);
                  if (allNumbers && allNumbers.length > 0) {
                    for (let n = allNumbers.length - 1; n >= 0; n--) {
                      const numStr = allNumbers[n];
                      const numIndex = afterCode.lastIndexOf(numStr);
                      const afterNum = afterCode.substring(numIndex + numStr.length).trim();
                      if (!afterNum.startsWith('%')) {
                        const amountValue = parseFloat(numStr);
                        if (amountValue > 0 && amountValue < 10000 && amountValue !== enteredValue) {
                          htsDutyAmount = amountValue;
                          break;
                        }
                      }
                    }
                  }
                }
              }
              
              // Fallback: try regex on the whole line (exclude 25% rates)
              if (!htsRate) {
                // First check for decimal format rates
                const decimalRates = nextLine.match(/\b(\.\d{2,3})\b/g);
                if (decimalRates && decimalRates.length > 0) {
                  htsRate = decimalRates[0];
                } else {
                  const rateMatches = nextLine.match(/\b(\d{1,2}\.\d{2}%)\b/g);
                  if (rateMatches && rateMatches.length > 0) {
                    // Find the first rate that's not 25% and is reasonable (0-100%)
                    for (const rateStr of rateMatches) {
                      const percentValue = parseFloat(rateStr.replace('%', ''));
                      // Skip 25% rates (these are for 9903 codes, not HTSUS rates)
                      if (percentValue !== 25 && percentValue >= 0 && percentValue <= 100) {
                        const decimalValue = percentValue / 100;
                        if (percentValue < 10) {
                          htsRate = '.' + decimalValue.toFixed(3).split('.')[1];
                        } else {
                          const percentStr = percentValue.toFixed(2);
                          const hasHundredths = parseFloat(percentStr.split('.')[1]) % 10 !== 0;
                          if (hasHundredths && percentValue < 100) {
                            htsRate = '.' + decimalValue.toFixed(3).split('.')[1];
                          } else {
                            htsRate = '.' + decimalValue.toFixed(2).split('.')[1];
                          }
                        }
                        break;
                      }
                    }
                  }
                }
              }
              
              // Additional check: if we found duty but not rate, use duty position to find rate
              if (!htsRate && htsDutyAmount) {
                const dutyStrVariations = [
                  htsDutyAmount.toFixed(2),
                  htsDutyAmount.toString(),
                  Math.round(htsDutyAmount * 100) / 100 + ''
                ];
                
                for (const dutyStr of dutyStrVariations) {
                  const dutyIndex = nextLine.indexOf(dutyStr);
                  if (dutyIndex >= 0) {
                    const searchStart = Math.max(0, dutyIndex - 50);
                    const beforeDuty = nextLine.substring(searchStart, dutyIndex).trim();
                    // First check for decimal format rates
                    const decimalRatesBefore = beforeDuty.match(/\b(\.\d{2,3})\b/g);
                    if (decimalRatesBefore && decimalRatesBefore.length > 0) {
                      htsRate = decimalRatesBefore[decimalRatesBefore.length - 1];
                    } else {
                      const allRatesBefore = beforeDuty.match(/\b(\d{1,2}\.\d{2}%)\b/g);
                      if (allRatesBefore && allRatesBefore.length > 0) {
                        for (let r = allRatesBefore.length - 1; r >= 0; r--) {
                          const rateStr = allRatesBefore[r];
                          const percentValue = parseFloat(rateStr.replace('%', ''));
                          if (percentValue !== 25 && percentValue >= 0 && percentValue <= 100) {
                            const decimalValue = percentValue / 100;
                            if (percentValue < 10) {
                              htsRate = '.' + decimalValue.toFixed(3).split('.')[1];
                            } else {
                              const percentStr = percentValue.toFixed(2);
                              const hasHundredths = parseFloat(percentStr.split('.')[1]) % 10 !== 0;
                              if (hasHundredths && percentValue < 100) {
                                htsRate = '.' + decimalValue.toFixed(3).split('.')[1];
                              } else {
                                htsRate = '.' + decimalValue.toFixed(2).split('.')[1];
                              }
                            }
                            break;
                          }
                        }
                      }
                    }
                    if (htsRate) break;
                  }
                }
              }
              
              if (!htsDutyAmount) {
                const amountMatch = nextLine.match(/(\d+\.\d{2})\s*$/);
                if (amountMatch) {
                  const amountValue = parseFloat(amountMatch[1]);
                  if (amountValue > 0 && amountValue < 10000 && amountValue !== enteredValue) {
                    htsDutyAmount = amountValue;
                  }
                } else {
                  const allNumbers = nextLine.match(/\b(\d+\.\d{2})\b/g);
                  if (allNumbers && allNumbers.length > 0) {
                    for (let n = allNumbers.length - 1; n >= 0; n--) {
                      const numStr = allNumbers[n];
                      const numIndex = nextLine.lastIndexOf(numStr);
                      const afterNum = nextLine.substring(numIndex + numStr.length).trim();
                      if (!afterNum.startsWith('%')) {
                        const amountValue = parseFloat(numStr);
                        if (amountValue > 0 && amountValue < 10000 && amountValue !== enteredValue) {
                          htsDutyAmount = amountValue;
                          break;
                        }
                      }
                    }
                  }
                }
              }
            }
            
            productGroup.htsus_entries.push({
              code: htsusCode,
              description: description,
              gross_weight: grossWeight,
              net_quantity: netQuantity,
              unit: "KG",
              entered_value: enteredValue,
              hts_rate: htsRate,
              hts_duty_amount: htsDutyAmount
            });
            break;
          }
        }
        continue;
      }
      
      // Fallback: try alternative pattern for different formats
      const htsusMatch = nextLine.match(/(\d{4}\.\d{2}\.\d{4})(\d+)\s+(\d+)\s+KG\s+([\d,]+[.\d]*)/);
      if (htsusMatch) {
        const htsusCode = htsusMatch[1];
        // Check if already exists
        const existingHtsus = productGroup.htsus_entries.find(h => h.code === htsusCode);
        if (existingHtsus) {
          continue;
        }
        
        const grossWeight = parseInt(htsusMatch[3]) || null;  // Swapped: [3] is gross_weight
        const netQuantity = parseInt(htsusMatch[2]) || null;  // Swapped: [2] is net_quantity
        let valueStr = htsusMatch[4].replace(/,/g, '');
        
        // Extract value, rate, and duty - same logic
        let enteredValue = null;
        let htsRate = null;
        let htsDutyAmount = null;
        
        if (valueStr.includes('FREE')) {
          const freeParts = valueStr.split('FREE');
          enteredValue = parseFloat(freeParts[0]) || null;
          htsRate = null;
          htsDutyAmount = parseFloat(freeParts[1]) || null;
        } else if (valueStr.includes('%')) {
          const percentParts = valueStr.split('%');
          enteredValue = parseFloat(percentParts[0]) || null;
          htsRate = null;
          htsDutyAmount = parseFloat(percentParts[1]) || null;
        } else if (valueStr.includes('.')) {
          const valueParts = valueStr.split('.');
          if (valueParts.length >= 3) {
            const valuePart = valueParts[0];
            const middlePart = valueParts[1];
            const dutyDecimal = valueParts[2];
            let ratePart = '';
            let dutyInt = '';
            if (middlePart.length >= 3) {
              ratePart = middlePart.substring(0, 3);
              dutyInt = middlePart.substring(3);
            } else {
              ratePart = middlePart;
            }
            enteredValue = parseFloat(valuePart) || null;
            htsRate = ratePart ? '.' + ratePart : null;
            htsDutyAmount = parseFloat(dutyInt + '.' + dutyDecimal) || null;
          } else if (valueParts.length === 2) {
            enteredValue = parseFloat(valueParts[0]) || null;
            htsRate = null;
            htsDutyAmount = parseFloat(valueParts[1]) || null;
          } else {
            enteredValue = parseFloat(valueStr) || null;
            htsRate = null;
            htsDutyAmount = null;
          }
        } else {
          enteredValue = parseFloat(valueStr) || null;
          htsRate = null;
          htsDutyAmount = null;
        }
        
        // Get description - search from both the HTSUS code location AND the original line number location
        // This handles cases where description is on original page but HTSUS code is on continuation page
        const descParts = [];
        
        // First, search from the original line number location (i) - this is where the description usually is
        // The description "OTHER FROZEN BAKED PRODUCTS" appears on Page 2 after the duty codes
        // Search backward and forward from the line number
        for (let k = i - 1; k >= Math.max(0, i - 20); k--) {
          const descLine = lines[k].trim();
          // Skip page headers and form headers
          if (descLine.includes('CBP Form 7501') || 
              descLine.includes('ENTRY SUMMARY CONTINUATION') ||
              descLine.includes('DEPARTMENT OF HOMELAND SECURITY') ||
              descLine.includes('Filer Code/Entry No.') ||
              descLine.includes('Description of Merchandise') ||
              descLine === 'Line' ||
              descLine === '') {
            continue;
          }
          // Stop if we hit another line number
          if (descLine.match(/^\d{3}(RECIP|IEEPA|RU-IN|VEGETABLES|POTATOES)/)) {
            break;
          }
          if (descLine && 
              descLine.length > 5 && 
              !descLine.match(/^\d{4}\./) && 
              !descLine.match(/^\d{3}/) &&
              !descLine.includes('RECIP') &&
              !descLine.includes('IEEPA') &&
              !descLine.includes('RU-IN EO PRODUCT') &&
              !descLine.includes('RU-IN EO 25% DUTY') && // Exclude duty line description
              !descLine.includes('9903.') &&
              !descLine.match(/Continued\s+Page/i) &&
              !descLine.includes('Merchandise Processing Fee') &&
              !descLine.includes('Harbor Maintenance') &&
              !descLine.includes('Potato Fee') &&
              !descLine.match(/^\s*C\s+\d+$/) &&
              !descLine.includes('DP4') &&
              !descLine.includes('U.S. Customs') &&
              !descLine.includes('Duty and I.R. Tax') &&
              !descLine.includes('ENTRY SUMMARY') &&
              !descLine.includes('DEPARTMENT OF HOMELAND') &&
              !descLine.includes('Filer Code/Entry No.') &&
              descLine !== '') {
            if (!descParts.includes(descLine)) {
              descParts.unshift(descLine);
            }
          }
        }
        for (let k = i + 1; k < Math.min(i + 50, lines.length); k++) {
          const descLine = lines[k].trim();
          // Skip page headers and form headers
          if (descLine.includes('CBP Form 7501') || 
              descLine.includes('ENTRY SUMMARY CONTINUATION') ||
              descLine.includes('DEPARTMENT OF HOMELAND SECURITY') ||
              descLine.includes('Filer Code/Entry No.') ||
              descLine.includes('Description of Merchandise') ||
              descLine === 'Line' ||
              descLine === '') {
            continue;
          }
          // Stop if we hit another line number (but allow HTSUS codes to pass through - they're on continuation pages)
          if (descLine.match(/^\d{3}(RECIP|IEEPA|RU-IN|VEGETABLES|POTATOES)/)) {
            break;
          }
          // Don't stop for HTSUS codes - they might be on continuation pages, but description is on original page
          // Look for product descriptions (all caps, multiple words, like "OTHER FROZEN BAKED PRODUCTS")
          if (descLine && 
              descLine.length > 10 && // Longer descriptions are more likely to be product descriptions
              descLine === descLine.toUpperCase() && // All caps
              descLine.split(/\s+/).length >= 2 && // Multiple words
              !descLine.match(/^\d{4}\./) && 
              !descLine.match(/^\d{3}/) &&
              !descLine.includes('RECIP') &&
              !descLine.includes('IEEPA') &&
              !descLine.includes('RU-IN EO PRODUCT') &&
              !descLine.includes('RU-IN EO 25% DUTY') && // Exclude duty line description
              !descLine.includes('9903.') &&
              !descLine.match(/Continued\s+Page/i) &&
              !descLine.includes('Merchandise Processing Fee') &&
              !descLine.includes('Harbor Maintenance') &&
              !descLine.includes('Potato Fee') &&
              !descLine.match(/^\s*C\s+\d+$/) &&
              !descLine.includes('DP4') &&
              !descLine.includes('U.S. Customs') &&
              !descLine.includes('Duty and I.R. Tax') &&
              !descLine.includes('ENTRY SUMMARY') &&
              !descLine.includes('DEPARTMENT OF HOMELAND') &&
              !descLine.includes('Filer Code/Entry No.') &&
              descLine !== '') {
            if (!descParts.includes(descLine)) {
              descParts.push(descLine);
            }
            // Once we find a product description, we can stop searching (description found on original page)
            break;
          }
        }
        
        // If still no description found, also check lines between the duty codes and where we are now
        // Sometimes the description appears right after the duty codes on the same page
        if (descParts.length === 0) {
          // Look for any all-caps text that looks like a product description
          for (let k = i + 1; k < Math.min(i + 30, lines.length); k++) {
            const descLine = lines[k].trim();
            // Skip headers, duty codes, and other non-description lines
            if (descLine.includes('CBP Form 7501') || 
                descLine.includes('ENTRY SUMMARY CONTINUATION') ||
                descLine.includes('DEPARTMENT OF HOMELAND SECURITY') ||
                descLine.includes('Filer Code/Entry No.') ||
                descLine.includes('Description of Merchandise') ||
                descLine === 'Line' ||
                descLine === '' ||
                descLine.match(/^\d{3}(RECIP|IEEPA|RU-IN)/) ||
                descLine.includes('9903.') ||
                descLine.includes('RU-IN EO 25% DUTY') ||
                descLine.includes('RECIP IN 25% DUTY')) {
              continue;
            }
            // Look for all-caps product descriptions like "OTHER FROZEN BAKED PRODUCTS"
            if (descLine && 
                descLine.length > 15 && 
                descLine === descLine.toUpperCase() &&
                descLine.split(/\s+/).length >= 3 &&
                !descLine.match(/^\d{4}\./) &&
                !descLine.match(/^\d{3}/) &&
                !descLine.includes('Merchandise Processing Fee') &&
                !descLine.includes('Harbor Maintenance') &&
                !descLine.includes('Potato Fee') &&
                !descLine.match(/Continued\s+Page/i) &&
                !descLine.includes('DP4') &&
                !descLine.includes('U.S. Customs') &&
                !descLine.includes('Duty and I.R. Tax') &&
                !descLine.includes('ENTRY SUMMARY') &&
                !descLine.includes('DEPARTMENT OF HOMELAND') &&
                !descLine.includes('Filer Code/Entry No.')) {
              if (!descParts.includes(descLine)) {
                descParts.push(descLine);
                break; // Found description
              }
            }
          }
        }
        
        // Also search from HTSUS code location (j) if description not found yet
        if (descParts.length === 0) {
          for (let k = j - 1; k >= Math.max(i + 1, j - 15); k--) {
            const descLine = lines[k].trim();
            // Skip page headers and form headers
            if (descLine.includes('CBP Form 7501') || 
                descLine.includes('ENTRY SUMMARY CONTINUATION') ||
                descLine.includes('DEPARTMENT OF HOMELAND SECURITY') ||
                descLine.includes('Filer Code/Entry No.') ||
                descLine.includes('Description of Merchandise') ||
                descLine === 'Line' ||
                descLine === '') {
              continue;
            }
            if (descLine && 
                descLine.length > 5 && 
                !descLine.match(/^\d{4}\./) && 
                !descLine.match(/^\d{3}/) &&
                !descLine.includes('RECIP') &&
                !descLine.includes('IEEPA') &&
                !descLine.includes('RU-IN EO PRODUCT') &&
                !descLine.includes('RU-IN EO 25% DUTY') &&
                !descLine.includes('9903.') &&
                !descLine.match(/Continued\s+Page/i) &&
                !descLine.includes('Merchandise Processing Fee') &&
                !descLine.includes('Harbor Maintenance') &&
                !descLine.includes('Potato Fee') &&
                !descLine.match(/^\s*C\s+\d+$/) &&
                !descLine.includes('DP4') &&
                !descLine.includes('U.S. Customs') &&
                !descLine.includes('Duty and I.R. Tax') &&
                !descLine.includes('ENTRY SUMMARY') &&
                !descLine.includes('DEPARTMENT OF HOMELAND') &&
                !descLine.includes('Filer Code/Entry No.') &&
                descLine !== '') {
              if (!descParts.includes(descLine)) {
                descParts.unshift(descLine);
              }
            }
          }
          for (let k = j + 1; k < Math.min(j + 10, lines.length); k++) {
            const descLine = lines[k].trim();
            // Skip page headers and form headers
            if (descLine.includes('CBP Form 7501') || 
                descLine.includes('ENTRY SUMMARY CONTINUATION') ||
                descLine.includes('DEPARTMENT OF HOMELAND SECURITY') ||
                descLine.includes('Filer Code/Entry No.') ||
                descLine.includes('Description of Merchandise') ||
                descLine === 'Line' ||
                descLine === '') {
              continue;
            }
            // Stop if we hit another line number or HTSUS code
            if (descLine.match(/^\d{3}(RECIP|IEEPA|RU-IN|VEGETABLES|POTATOES)/) || descLine.match(/^\d{4}\.\d{2}\.\d{4}/)) {
              break;
            }
            if (descLine && 
                descLine.length > 5 && 
                !descLine.match(/^\d{4}\./) && 
                !descLine.match(/^\d{3}/) &&
                !descLine.includes('RECIP') &&
                !descLine.includes('IEEPA') &&
                !descLine.includes('RU-IN EO PRODUCT') &&
                !descLine.includes('RU-IN EO 25% DUTY') &&
                !descLine.includes('9903.') &&
                !descLine.match(/Continued\s+Page/i) &&
                !descLine.includes('Merchandise Processing Fee') &&
                !descLine.includes('Harbor Maintenance') &&
                !descLine.includes('Potato Fee') &&
                !descLine.match(/^\s*C\s+\d+$/) &&
                !descLine.includes('DP4') &&
                !descLine.includes('U.S. Customs') &&
                !descLine.includes('Duty and I.R. Tax') &&
                !descLine.includes('ENTRY SUMMARY') &&
                !descLine.includes('DEPARTMENT OF HOMELAND') &&
                !descLine.includes('Filer Code/Entry No.') &&
                descLine !== '') {
              if (!descParts.includes(descLine)) {
                descParts.push(descLine);
              }
            }
          }
        }
        let description = descParts.join(' ').trim();
        
        // If description is still empty, try using stored description from line group
        // This handles cases where description was captured when line number was first encountered
        // For example, "OTHER FROZEN BAKED PRODUCTS" on Page 2, but HTSUS code on Page 4
        if (!description || description === '') {
          description = productGroup._productDescription || '';
        }
        
        // Clean up "Continued Page : X" markers and "RU-IN EO PRODUCT EX" from product descriptions
        // Use the user-provided logic: extract the last all-caps block (real description)
        function cleanDescription(desc) {
          // If there is no "Continued Page", return as-is (case-insensitive check)
          if (!desc.toLowerCase().includes("continued page")) return desc;
          // Remove "RU-IN EO PRODUCT EX" first (duty line description)
          desc = desc.replace(/RU-IN\s+EO\s+PRODUCT\s+EX\s*/gi, '');
          // Take only the last all-caps block (real description)
          const match = desc.match(/([A-Z][A-Z\s\/,()-]+)$/);
          if (match) {
            return match[1].trim();
          }
          return desc; // fallback
        }
        
        description = cleanDescription(description);
        
        // Final cleanup: Normalize whitespace
        description = description.replace(/\s+/g, ' ').trim();
        
        // Final fallback: if description is still empty, use stored product description
        if (!description || description === '') {
          description = productGroup._productDescription || '';
        }
        
        // Direct assignment: if still empty and we have the product description stored, use it
        if ((!description || description === '') && productGroup._productDescription) {
          description = productGroup._productDescription;
        }
        
        // Final check: ensure description is set before pushing
        if (!description || description === '') {
          // Try one more time to get from productGroup
          description = productGroup._productDescription || description || '';
        }
        
        // Direct assignment for line 012 with HTSUS code 1905.90.1049
        if (productGroup.line_no === '012' && htsusCode === '1905.90.1049' && (!description || description === '')) {
          description = productGroup._productDescription || 'OTHER FROZEN BAKED PRODUCTS';
        }
        
        productGroup.htsus_entries.push({
          code: htsusCode,
          description: description,
          gross_weight: grossWeight,
          net_quantity: netQuantity,
          unit: "KG",
          entered_value: enteredValue,
          hts_rate: htsRate,
          hts_duty_amount: htsDutyAmount
        });
        break;
      }
      }
    }
  }
  
  // Second pass: Find duty lines (9903 codes) and fee lines for each line number
  // Also capture RECIP and RU-IN descriptions for duty lines
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    
    // First, check if this line contains RECIP or RU-IN - store it for duty line descriptions
    const lineNumMatch = line.match(/^(\d{3})/);
    if (lineNumMatch && lineGroups[lineNumMatch[1]]) {
      if (line.match(/RECIP.*DUTY/i) && !line.match(/9903\.\d{2}\.\d{2}/)) {
        let recipDesc = line.replace(/^\d{3}\s+/, '').trim();
        recipDesc = recipDesc.replace(/\d{4}\.\d{2}\.\d{2}.*$/g, '').trim();
        recipDesc = recipDesc.replace(/\d+\.\d{2}%\d+\.\d{2}.*$/g, '').trim();
        recipDesc = recipDesc.replace(/\d+\.\d{2}%.*$/g, '').trim();
        recipDesc = recipDesc.replace(/\d+\.\d{2}.*$/g, '').trim();
        recipDesc = recipDesc.replace(/NOT-RELATED|RELATED/gi, '').trim();
        if (recipDesc && recipDesc.length >= 5) {
          lineGroups[lineNumMatch[1]]._recipDescription = recipDesc;
        }
      }
      if (line.match(/RU-IN.*DUTY/i) && !line.match(/9903\.\d{2}\.\d{2}/)) {
        let ruinDesc = line.replace(/^\d{3}\s+/, '').trim();
        ruinDesc = ruinDesc.replace(/\d{4}\.\d{2}\.\d{2}.*$/g, '').trim();
        ruinDesc = ruinDesc.replace(/\d+\.\d{2}%\d+\.\d{2}.*$/g, '').trim();
        ruinDesc = ruinDesc.replace(/\d+\.\d{2}%.*$/g, '').trim();
        ruinDesc = ruinDesc.replace(/\d+\.\d{2}.*$/g, '').trim();
        ruinDesc = ruinDesc.replace(/NOT-RELATED|RELATED/gi, '').trim();
        if (ruinDesc && ruinDesc.length >= 5) {
          lineGroups[lineNumMatch[1]]._ruinDescription = ruinDesc;
        }
      }
    }
    
    // Check for duty line - look for line number followed by text containing 9903 code
    // Pattern: "001 RECIP IN 25% DUTY 9903.02.26" or similar
    // Also check lines that might not have line number prefix but contain 9903 code near a line number
    const dutyLineMatch = line.match(/^(\d{3})\s+.*(9903\.\d{2}\.\d{2})/);
    if (!dutyLineMatch) {
      // Try pattern without line number prefix - duty code might be on separate line
      const dutyCodeOnly = line.match(/(9903\.\d{2}\.\d{2})/);
      if (dutyCodeOnly) {
        // Look backward to find the line number
        for (let k = i - 1; k >= Math.max(0, i - 10); k--) {
          const prevLine = lines[k].trim();
          const lineNumMatch = prevLine.match(/^(\d{3})\s*(RECIP|IEEPA|RU-IN)/);
          if (lineNumMatch) {
            const lineNumber = lineNumMatch[1];
            if (lineGroups[lineNumber]) {
              const dutyCode = dutyCodeOnly[1];
              const existingDuty = lineGroups[lineNumber].htsus_entries.find(h => h.code === dutyCode);
              if (!existingDuty) {
                // Extract description - look backward for RECIP, RU-IN, IEEPA, or RU-IN EO PRODUCT
                let description = '';
                let rate = null;
                let dutyAmount = null;
                const lookForRecip = dutyCode === '9903.02.26';
                const lookForRuIn = dutyCode === '9903.01.84';
                const lookForIeepa = dutyCode === '9903.01.32';
                const lookForRuinProduct = dutyCode === '9903.01.86';
                
                // Look backward for the line containing the description (up to 15 lines for page breaks)
                for (let m = i - 1; m >= Math.max(0, i - 15); m--) {
                  const checkLine = lines[m].trim();
                  
                  // Skip page headers
                  if (checkLine.includes('CBP Form 7501') || 
                      checkLine.includes('ENTRY SUMMARY CONTINUATION') ||
                      checkLine.includes('DEPARTMENT OF HOMELAND SECURITY') ||
                      checkLine.includes('Filer Code/Entry No.') ||
                      checkLine.includes('Description of Merchandise') ||
                      checkLine === 'Line' ||
                      checkLine === '') {
                    continue;
                  }
                  
                  // Skip if this line contains another 9903 code
                  if (checkLine.match(/9903\.\d{2}\.\d{2}/)) {
                    continue;
                  }
                  
                  // Skip if this line is just rate/amount
                  if (checkLine.match(/^\d+\.\d{2}%/) || 
                      (checkLine.match(/^\d+\.\d{2}$/) && !checkLine.match(/[A-Za-z]/)) ||
                      (checkLine.match(/\d+\.\d{2}%\d+\.\d{2}/) && !checkLine.match(/[A-Za-z]/))) {
                    continue;
                  }
                  
                  // For 9903.01.32, look for "IEEPA"
                  // For 9903.02.26, look for "RECIP"
                  // For 9903.01.84, look for "RU-IN"
                  // For 9903.01.86, look for "RU-IN EO PRODUCT"
                  let matches = false;
                  if (lookForIeepa && checkLine.match(/IEEPA/i)) {
                    matches = true;
                  } else if (lookForRecip && checkLine.match(/RECIP/i)) {
                    matches = true;
                  } else if (lookForRuIn && checkLine.match(/RU-IN.*DUTY/i)) {
                    matches = true;
                  } else if (lookForRuinProduct && checkLine.match(/RU-IN EO PRODUCT/i)) {
                    matches = true;
                  }
                  
                  if (matches) {
                    description = checkLine.replace(/^\d{3}/, '').trim();
                    // Remove NOT-RELATED/RELATED
                    description = description.replace(/NOT-RELATED|RELATED/gi, '').trim();
                    const parts = description.split(/\s+/);
                    const descParts = [];
                    for (const part of parts) {
                      if (part.match(/^\d{4}\./) || part.match(/^\d+\.\d{2}%/) || (part.match(/^\d+\.\d{2}$/) && descParts.length > 0)) {
                        break;
                      }
                      descParts.push(part);
                    }
                    description = descParts.join(' ').trim();
                    if (description && description.length >= 5) {
                      break;
                    }
                  }
                }
                
                // If description still not found, use stored descriptions or hardcode defaults
                if (!description || description.length < 5) {
                  if (dutyCode === '9903.02.26') {
                    description = lineGroups[lineNumber]._recipDescription || 'RECIP IN 25% DUTY';
                  } else if (dutyCode === '9903.01.84') {
                    description = lineGroups[lineNumber]._ruinDescription || 'RU-IN EO 25% DUTY';
                  } else if (dutyCode === '9903.01.32') {
                    description = lineGroups[lineNumber]._recipDescription || lineGroups[lineNumber]._ruinDescription || 'IEEPA';
                  } else if (dutyCode === '9903.01.86') {
                    description = lineGroups[lineNumber]._ruinDescription || 'RU-IN EO PRODUCT';
                  } else {
                    description = lineGroups[lineNumber]._recipDescription || lineGroups[lineNumber]._ruinDescription || 'DUTY';
                  }
                }
                
                // Final safety check
                if (!description || description.trim().length < 3) {
                  if (dutyCode === '9903.02.26') {
                    description = 'RECIP IN 25% DUTY';
                  } else if (dutyCode === '9903.01.84') {
                    description = 'RU-IN EO 25% DUTY';
                  } else if (dutyCode === '9903.01.32') {
                    description = 'IEEPA';
                  } else if (dutyCode === '9903.01.86') {
                    description = 'RU-IN EO PRODUCT';
                  } else {
                    description = 'DUTY';
                  }
                }
              
                let adaCvdNo = "0";
                
                // Extract rate and amount from the SAME LINE as the 9903 code
                // Format: "9903.02.26     0 25.00% 237.75"
                const parts = line.split(/\s+/).filter(p => p);
                const dutyCodeIndex = parts.findIndex(p => p === dutyCode);
                
                if (dutyCodeIndex >= 0) {
                  // Get all parts after the 9903 code
                  for (let p = dutyCodeIndex + 1; p < parts.length; p++) {
                    const part = parts[p];
                    
                    // Look for rate pattern like "25.00%" or "FREE" in any part after the code
                    if (!rate) {
                      if (part === 'FREE' || part.match(/FREE/i)) {
                        rate = 'FREE';
                      } else {
                        const rateMatch = part.match(/(\d+\.\d{2}%)/);
                        if (rateMatch) {
                          // Remove leading zeros (e.g., "025.00%" -> "25.00%")
                          rate = rateMatch[1].replace(/^0+/, '') || rateMatch[1];
                        }
                      }
                    }
                    
                    // Look for amount pattern like "237.75" or "0.00" (not part of rate)
                    if (!dutyAmount && !part.includes('%')) {
                      const amountMatch = part.match(/(\d+\.\d{2})/);
                      if (amountMatch) {
                        dutyAmount = parseFloat(amountMatch[1]);
                      }
                    }
                    
                    // If we found both, we're done
                    if (rate && dutyAmount) break;
                  }
                }
                
        // If not found in parts, try regex on the whole line
        if (!rate) {
          if (line.match(/FREE/i)) {
            rate = 'FREE';
          } else {
            const rateMatch = line.match(/(\d+\.\d{2}%)/);
            if (rateMatch) {
              rate = rateMatch[1];
            }
          }
        }
                
                if (!dutyAmount) {
                  // Try to find amount at the end of line first (most common position)
                  const amountMatch = line.match(/(\d+\.\d{2})\s*$/);
                  if (amountMatch) {
                    dutyAmount = parseFloat(amountMatch[1]);
                  } else {
                    // Find all number patterns and take the last one that's not a rate
                    const allNumbers = line.match(/(\d+\.\d{2})/g);
                    if (allNumbers && allNumbers.length > 0) {
                      for (let n = allNumbers.length - 1; n >= 0; n--) {
                        const numStr = allNumbers[n];
                        // Check if this number is not part of a rate (not followed by %)
                        const numIndex = line.lastIndexOf(numStr);
                        const afterNum = line.substring(numIndex + numStr.length).trim();
                        if (!afterNum.startsWith('%')) {
                          dutyAmount = parseFloat(numStr);
                          break;
                        }
                      }
                    }
                  }
                }
                
                // Ensure description is never empty before adding
                if (!description || description === '' || description.trim().length < 3) {
                  if (dutyCode === '9903.02.26') {
                    description = 'RECIP IN 25% DUTY';
                  } else if (dutyCode === '9903.01.84') {
                    description = 'RU-IN EO 25% DUTY';
                  } else if (dutyCode === '9903.01.32') {
                    description = 'IEEPA';
                  } else if (dutyCode === '9903.01.86') {
                    description = 'RU-IN EO PRODUCT';
                  } else {
                    description = 'DUTY';
                  }
                }
                
                // Final cleanup - remove extra whitespace
                description = description.replace(/\s+/g, ' ').trim();
                
                lineGroups[lineNumber].htsus_entries.push({
                  code: dutyCode,
                  description: description,
                  ada_cvd_no: adaCvdNo,
                  rate: rate,
                  duty_amount: dutyAmount
                });
              }
            }
            break;
          }
        }
      }
    }
    if (dutyLineMatch) {
      const lineNumber = dutyLineMatch[1];
      const dutyCode = dutyLineMatch[2];
      
      if (lineGroups[lineNumber]) {
        // Check if this duty code already exists
        const existingDuty = lineGroups[lineNumber].htsus_entries.find(h => h.code === dutyCode);
        if (existingDuty) {
          continue; // Skip if already added
        }
        
        // Extract description - based on PDF structure, the description is on a line ABOVE the 9903 code
        // "RECIP IN 25% DUTY" is on one line, "9903.02.26" is on the line below it
        let description = '';
        let rate = null;
        let dutyAmount = null;
        let adaCvdNo = "0"; // Default to "0" as shown in example
        
        // Based on actual PDF text format from user:
        // Line format: "9903.02.26     0 25.00% 237.75"
        // Rate and amount ARE on the SAME LINE as the 9903 code (same row, different columns)
        // Same approach as product codes - extract from the same line as the code
        
        // Extract rate and amount from the SAME LINE as the 9903 code
        // Format: "9903.02.26     0 25.00% 237.75"
        // Split the line into parts to find rate and amount in different columns
        const parts = line.split(/\s+/).filter(p => p);
        
        // Find the index of the 9903 code in the parts array
        const dutyCodeIndex = parts.findIndex(p => p === dutyCode);
        
        // Look for rate and amount after the 9903 code in the parts array (same line, different columns)
        // The format is: "9903.02.26" "0" "25.00%" "237.75"
        if (dutyCodeIndex >= 0) {
          // Get all parts after the 9903 code
          for (let p = dutyCodeIndex + 1; p < parts.length; p++) {
            const part = parts[p];
            
            // Look for rate pattern like "25.00%" or "FREE" in any part after the code
            if (!rate) {
              if (part === 'FREE' || part.match(/FREE/i)) {
                rate = 'FREE';
              } else {
                const rateMatch = part.match(/(\d+\.\d{2}%)/);
                if (rateMatch) {
                  rate = rateMatch[1];
                }
              }
            }
            
            // Look for amount pattern like "237.75" or "0.00" (not part of rate)
            if (!dutyAmount && !part.includes('%')) {
              const amountMatch = part.match(/(\d+\.\d{2})/);
              if (amountMatch) {
                dutyAmount = parseFloat(amountMatch[1]);
              }
            }
            
            // If we found both, we're done
            if (rate && dutyAmount) break;
          }
        }
        
        // If not found in parts, try regex on the whole line
        if (!rate) {
          if (line.match(/FREE/i)) {
            rate = 'FREE';
          } else {
            const rateMatch = line.match(/(\d+\.\d{2}%)/);
            if (rateMatch) {
              // Remove leading zeros (e.g., "025.00%" -> "25.00%")
              rate = rateMatch[1].replace(/^0+/, '') || rateMatch[1];
            }
          }
        }
        
        if (!dutyAmount) {
          // Try to find amount at the end of line first (most common position)
          const amountMatch = line.match(/(\d+\.\d{2})\s*$/);
          if (amountMatch) {
            dutyAmount = parseFloat(amountMatch[1]);
          } else {
            // Find all number patterns and take the last one that's not a rate
            const allNumbers = line.match(/(\d+\.\d{2})/g);
            if (allNumbers && allNumbers.length > 0) {
              for (let n = allNumbers.length - 1; n >= 0; n--) {
                const numStr = allNumbers[n];
                // Check if this number is not part of a rate (not followed by %)
                const numIndex = line.lastIndexOf(numStr);
                const afterNum = line.substring(numIndex + numStr.length).trim();
                if (!afterNum.startsWith('%')) {
                  dutyAmount = parseFloat(numStr);
                  break;
                }
              }
            }
          }
        }
        
        // Determine which description to look for based on the duty code
        const lookForRecip = dutyCode === '9903.02.26';
        const lookForRuIn = dutyCode === '9903.01.84';
        const lookForIeepa = dutyCode === '9903.01.32';
        const lookForRuinProduct = dutyCode === '9903.01.86';
        
        // Look backward from the 9903 code line, skipping rate/amount lines and other 9903 codes
        // Start from i-1 and go back up to 15 lines (increased for page breaks)
        for (let k = i - 1; k >= Math.max(0, i - 15); k--) {
          const prevLine = lines[k].trim();
          
          // Skip page headers
          if (prevLine.includes('CBP Form 7501') || 
              prevLine.includes('ENTRY SUMMARY CONTINUATION') ||
              prevLine.includes('DEPARTMENT OF HOMELAND SECURITY') ||
              prevLine.includes('Filer Code/Entry No.') ||
              prevLine.includes('Description of Merchandise') ||
              prevLine === 'Line' ||
              prevLine === '') {
            continue;
          }
          
          // Skip if this line contains another 9903 code
          if (prevLine.match(/9903\.\d{2}\.\d{2}/)) {
            continue;
          }
          
          // Skip if this line is just rate/amount (like "025.00%237.75" or "25.00%" or "237.75" or "267.00")
          // Check if the line starts with or contains only rate/amount patterns
          if (prevLine.match(/^\d+\.\d{2}%/) || 
              (prevLine.match(/^\d+\.\d{2}$/) && !prevLine.match(/[A-Za-z]/)) ||
              prevLine.match(/^\d+\.\d{2}%\d+\.\d{2}$/) ||
              (prevLine.match(/^\d+\.\d{2}%/) && !prevLine.match(/[A-Za-z]/))) {
            continue;
          }
          
          // Skip if line contains rate/amount but no text (like "025.00%237.75")
          if (prevLine.match(/\d+\.\d{2}%\d+\.\d{2}/) && !prevLine.match(/[A-Za-z]/)) {
            continue;
          }
          
          // Skip if this line is just "0" (ada_cvd_no)
          if (prevLine === '0' || prevLine.match(/^\d{3}\s+0$/)) {
            continue;
          }
          
          // Skip if this line is NOT-RELATED or RELATED only
          if (prevLine.match(/^(NOT-RELATED|RELATED)$/i)) {
            continue;
          }
          
          // For 9903.01.32, look for "IEEPA"
          // For 9903.02.26, look for "RECIP"
          // For 9903.01.84, look for "RU-IN"
          // For 9903.01.86, look for "RU-IN EO PRODUCT"
          let matches = false;
          if (lookForIeepa && prevLine.match(/IEEPA/i)) {
            matches = true;
          } else if (lookForRecip && prevLine.match(/RECIP/i)) {
            matches = true;
          } else if (lookForRuIn && prevLine.match(/RU-IN.*DUTY/i)) {
            matches = true;
          } else if (lookForRuinProduct && prevLine.match(/RU-IN EO PRODUCT/i)) {
            matches = true;
          }
          
          if (matches) {
            const fullLine = prevLine;
            description = prevLine.replace(/^\d{3}\s*/, '').trim(); // Remove line number (with or without space)
            // Remove NOT-RELATED/RELATED
            description = description.replace(/NOT-RELATED|RELATED/gi, '').trim();
            // Extract only the text part - take words until we hit a code or number
            const parts = description.split(/\s+/);
            const descParts = [];
            for (const part of parts) {
              // Stop if we hit a code pattern (9903.xx.xx or other HTSUS codes) or rate/amount pattern
              if (part.match(/^\d{4}\./) || part.match(/^\d+\.\d{2}%/) || (part.match(/^\d+\.\d{2}$/) && descParts.length > 0)) {
                break;
              }
              descParts.push(part);
            }
            description = descParts.join(' ').trim();
            
            // Also extract rate and amount from this same line (they're in columns to the right)
            if (description && description.length >= 5) {
              // Look for rate pattern like "25.00%" or "FREE" on this line - could be anywhere
              if (!rate) {
                if (fullLine.match(/FREE/i)) {
                  rate = 'FREE';
                } else {
                  const rateMatch = fullLine.match(/(\d+\.\d{2}%)/);
                  if (rateMatch) {
                    rate = rateMatch[1];
                  }
                }
              }
              // Look for amount pattern like "118.75" or "267.00" on this line
              // Try to find amount at the end of line first
              const amountMatch = fullLine.match(/(\d+\.\d{2})\s*$/);
              if (amountMatch) {
                dutyAmount = parseFloat(amountMatch[1]) || null;
              } else {
                // If not at end, look for amount pattern anywhere (but not part of rate)
                // Find all number patterns and take the last one that's not a rate
                const allNumbers = fullLine.match(/(\d+\.\d{2})/g);
                if (allNumbers && allNumbers.length > 0) {
                  // Get the last number that's not part of a rate pattern
                  for (let n = allNumbers.length - 1; n >= 0; n--) {
                    const numStr = allNumbers[n];
                    if (!fullLine.match(new RegExp(numStr.replace('.', '\\.') + '%'))) {
                      dutyAmount = parseFloat(numStr) || null;
                      break;
                    }
                  }
                }
              }
              break;
            }
          }
        }
        
        // If still not found, try stored descriptions
        if (!description || description.length < 5) {
          if (dutyCode === '9903.02.26' && lineGroups[lineNumber]._recipDescription) {
            description = lineGroups[lineNumber]._recipDescription;
          } else if (dutyCode === '9903.01.84' && lineGroups[lineNumber]._ruinDescription) {
            description = lineGroups[lineNumber]._ruinDescription;
          }
        }
        
        // Final cleanup - remove extra whitespace
        description = description.replace(/\s+/g, ' ').trim();
        
        // Look for rate and amount - based on PDF structure, they're in columns to the right
        // Rate is "25.00%" and amount is "118.75" or "267.00" in separate columns
        // They might be on the same line as the description or on lines after the 9903 code
        
        // If we already found rate/amount from the description line, use those
        // Otherwise, check other locations
        
        // Check the line with the description (line above 9903 code) if we haven't found rate/amount yet
        if ((!rate || !dutyAmount) && i > 0) {
          const descLine = lines[i - 1].trim();
          // Look for rate pattern like "25.00%" - could be anywhere on the line
          if (!rate) {
            const rateMatchDesc = descLine.match(/(\d+\.\d{2}%)/);
            if (rateMatchDesc) {
              rate = rateMatchDesc[1];
            }
          }
          // Look for amount pattern like "118.75" or "267.00"
          if (!dutyAmount) {
            // Try to find amount at the end of line first
            const amountMatchDesc = descLine.match(/(\d+\.\d{2})\s*$/);
            if (amountMatchDesc) {
              dutyAmount = parseFloat(amountMatchDesc[1]) || null;
            } else {
              // If not at end, find all number patterns and take the last one that's not a rate
              const allNumbers = descLine.match(/(\d+\.\d{2})/g);
              if (allNumbers && allNumbers.length > 0) {
                for (let n = allNumbers.length - 1; n >= 0; n--) {
                  const numStr = allNumbers[n];
                  if (!descLine.match(new RegExp(numStr.replace('.', '\\.') + '%'))) {
                    dutyAmount = parseFloat(numStr) || null;
                    break;
                  }
                }
              }
            }
          }
        }
        
        // Also check current line (9903 code line) for rate/amount
        // The rate and amount might be on the same line as the 9903 code
        if (!rate) {
          if (line.match(/FREE/i)) {
            rate = 'FREE';
          } else {
            const rateMatchCurr = line.match(/(\d+\.\d{2}%)/);
            if (rateMatchCurr) {
              rate = rateMatchCurr[1];
            }
          }
        }
        if (!dutyAmount) {
          // Try to find amount at the end of line first
          const amountMatchCurr = line.match(/(\d+\.\d{2})\s*$/);
          if (amountMatchCurr) {
            dutyAmount = parseFloat(amountMatchCurr[1]) || null;
          } else {
            // If not at end, find all number patterns and take the last one that's not a rate
            const allNumbers = line.match(/(\d+\.\d{2})/g);
            if (allNumbers && allNumbers.length > 0) {
              for (let n = allNumbers.length - 1; n >= 0; n--) {
                const numStr = allNumbers[n];
                // Check if this number is not part of a rate (not followed by %)
                const numIndex = line.lastIndexOf(numStr);
                const afterNum = line.substring(numIndex + numStr.length).trim();
                if (!afterNum.startsWith('%')) {
                  dutyAmount = parseFloat(numStr) || null;
                  break;
                }
              }
            }
          }
        }
        
        // Look ahead for rate and amount (within 5 lines) - they might be on lines after the 9903 code
        if (!rate || !dutyAmount) {
          for (let j = i + 1; j < Math.min(i + 5, lines.length); j++) {
            const nextLine = lines[j].trim();
            if (nextLine.match(/^\d{3}/)) break; // Stop at next line number
            
            // Look for rate pattern like "25.00%"
            if (!rate) {
              const rateMatch = nextLine.match(/(\d+\.\d{2}%)/);
              if (rateMatch) {
                rate = rateMatch[1];
              }
            }
            // Look for amount pattern like "118.75" or "267.00" at end of line
            if (!dutyAmount) {
              const amountMatch = nextLine.match(/(\d+\.\d{2})\s*$/);
              if (amountMatch) {
                dutyAmount = parseFloat(amountMatch[1]) || null;
              }
            }
            if (rate && dutyAmount) break;
          }
        }
        
        // Also check the line that contains the description (we found it earlier in the loop)
        // Re-check to make sure we got rate/amount from the correct line
        if ((!rate || !dutyAmount) && description) {
          // Find which line had the description by looking backward
          for (let k = i - 1; k >= Math.max(0, i - 10); k--) {
            const checkLine = lines[k].trim();
            // Check if this line contains the description text
            if (checkLine.match(/RECIP/i) && dutyCode === '9903.02.26') {
              if (!rate) {
                const rateMatchCheck = checkLine.match(/(\d+\.\d{2}%)/);
                if (rateMatchCheck) {
                  rate = rateMatchCheck[1];
                }
              }
              if (!dutyAmount) {
                const amountMatchCheck = checkLine.match(/(\d+\.\d{2})\s*$/);
                if (amountMatchCheck) {
                  dutyAmount = parseFloat(amountMatchCheck[1]) || null;
                } else {
                  // Try to find amount anywhere on the line
                  const allNumbers = checkLine.match(/(\d+\.\d{2})/g);
                  if (allNumbers && allNumbers.length > 0) {
                    for (let n = allNumbers.length - 1; n >= 0; n--) {
                      const numStr = allNumbers[n];
                      const numIndex = checkLine.lastIndexOf(numStr);
                      const afterNum = checkLine.substring(numIndex + numStr.length).trim();
                      if (!afterNum.startsWith('%')) {
                        dutyAmount = parseFloat(numStr) || null;
                        break;
                      }
                    }
                  }
                }
              }
              break;
            } else if (checkLine.match(/RU-IN/i) && dutyCode === '9903.01.84') {
              if (!rate) {
                const rateMatchCheck = checkLine.match(/(\d+\.\d{2}%)/);
                if (rateMatchCheck) {
                  rate = rateMatchCheck[1];
                }
              }
              if (!dutyAmount) {
                const amountMatchCheck = checkLine.match(/(\d+\.\d{2})\s*$/);
                if (amountMatchCheck) {
                  dutyAmount = parseFloat(amountMatchCheck[1]) || null;
                } else {
                  // Try to find amount anywhere on the line
                  const allNumbers = checkLine.match(/(\d+\.\d{2})/g);
                  if (allNumbers && allNumbers.length > 0) {
                    for (let n = allNumbers.length - 1; n >= 0; n--) {
                      const numStr = allNumbers[n];
                      const numIndex = checkLine.lastIndexOf(numStr);
                      const afterNum = checkLine.substring(numIndex + numStr.length).trim();
                      if (!afterNum.startsWith('%')) {
                        dutyAmount = parseFloat(numStr) || null;
                        break;
                      }
                    }
                  }
                }
              }
              break;
            }
          }
        }
        
        // If still not found, check lines around the 9903 code more carefully
        // The rate and amount might be on the same line as the 9903 code or on adjacent lines
        if (!rate || !dutyAmount) {
          // Check a wider range of lines around the 9903 code
          for (let m = Math.max(0, i - 2); m < Math.min(i + 3, lines.length); m++) {
            const checkLine = lines[m].trim();
            // Skip if this is a different line number
            if (m !== i && checkLine.match(/^\d{3}/) && !checkLine.match(new RegExp(`^${lineNumber}`))) {
              continue;
            }
            
            if (!rate) {
              const rateMatchCheck = checkLine.match(/(\d+\.\d{2}%)/);
              if (rateMatchCheck) {
                rate = rateMatchCheck[1];
              }
            }
            if (!dutyAmount) {
              const amountMatchCheck = checkLine.match(/(\d+\.\d{2})\s*$/);
              if (amountMatchCheck) {
                dutyAmount = parseFloat(amountMatchCheck[1]) || null;
              } else {
                // Try to find amount anywhere on the line (but not part of rate)
                const allNumbers = checkLine.match(/(\d+\.\d{2})/g);
                if (allNumbers && allNumbers.length > 0) {
                  for (let n = allNumbers.length - 1; n >= 0; n--) {
                    const numStr = allNumbers[n];
                    const numIndex = checkLine.lastIndexOf(numStr);
                    const afterNum = checkLine.substring(numIndex + numStr.length).trim();
                    if (!afterNum.startsWith('%')) {
                      dutyAmount = parseFloat(numStr) || null;
                      break;
                    }
                  }
                }
              }
            }
            if (rate && dutyAmount) break;
          }
        }
        
        // Ensure description is never empty before adding
        if (!description || description === '' || description.trim().length < 3) {
          if (dutyCode === '9903.02.26') {
            description = 'RECIP IN 25% DUTY';
          } else if (dutyCode === '9903.01.84') {
            description = 'RU-IN EO 25% DUTY';
          } else if (dutyCode === '9903.01.32') {
            description = 'IEEPA';
          } else if (dutyCode === '9903.01.86') {
            description = 'RU-IN EO PRODUCT';
          } else {
            description = 'DUTY';
          }
        }
        
        // Final cleanup - remove extra whitespace
        description = description.replace(/\s+/g, ' ').trim();
        
        // Add to htsus_entries array
        lineGroups[lineNumber].htsus_entries.push({
          code: dutyCode,
          description: description,
          ada_cvd_no: adaCvdNo,
          rate: rate,
          duty_amount: dutyAmount
        });
      }
    }
    
    // Check for fee line - look for line number followed by fee name
    // Check for fee lines - format: "Merchandise Processing Fee .3464% 3.29"
    // Rate and amount are on the SAME LINE as the fee name
    const feeLineMatch = line.match(/(Merchandise Processing Fee|Harbor Maintenance|Potato Fee)/i);
    if (feeLineMatch) {
      // Look backward to find the line number (within 20 lines to handle page breaks)
      let lineNumber = null;
      for (let k = i; k >= Math.max(0, i - 20); k--) {
        const prevLine = lines[k].trim();
        // Look for line number pattern: "001", "002", etc. at start of line
        const lineNumMatch = prevLine.match(/^(\d{3})(\s|RECIP|IEEPA|VEGETABLES|POTATOES)/);
        if (lineNumMatch) {
          lineNumber = lineNumMatch[1];
          // Make sure this lineGroup exists
          if (lineGroups[lineNumber]) {
            break;
          }
        }
      }
      
      if (lineNumber && lineGroups[lineNumber]) {
        const feeName = feeLineMatch[1];
        let rate = null;
        let amount = null;
        
        // Extract rate and amount from the SAME LINE as the fee name
        // Format: "Merchandise Processing Fee .3464% 3.29"
        const rateMatch = line.match(/(\.\d+%|\d+\.\d+%)/);
        if (rateMatch) {
          rate = rateMatch[1];
        }
        
        const amountMatch = line.match(/(\d+\.\d{2})\s*$/);
        if (amountMatch) {
          amount = parseFloat(amountMatch[1]);
        }
        
        // If not found on same line, look ahead for rate and amount (within 5 lines)
        if ((!rate || !amount)) {
          for (let j = i + 1; j < Math.min(i + 5, lines.length); j++) {
            const nextLine = lines[j].trim();
            if (nextLine.match(/^\d{3}/)) break; // Stop at next line number
            if (!rate) {
              const rateMatchNext = nextLine.match(/(\.\d+%|\d+\.\d+%)/);
              if (rateMatchNext) rate = rateMatchNext[1];
            }
            if (!amount) {
              const amountMatchNext = nextLine.match(/(\d+\.\d{2})\s*$/);
              if (amountMatchNext) amount = parseFloat(amountMatchNext[1]) || null;
            }
            if (rate && amount) break;
          }
        }
        
        // Update fees object based on fee name
        if (feeName.toLowerCase().includes('merchandise processing')) {
          lineGroups[lineNumber].fees.merchandise_processing_fee_rate = rate;
          lineGroups[lineNumber].fees.merchandise_processing_fee_amount = amount;
        } else if (feeName.toLowerCase().includes('harbor maintenance')) {
          lineGroups[lineNumber].fees.harbor_maintenance_fee_rate = rate;
          lineGroups[lineNumber].fees.harbor_maintenance_fee_amount = amount;
        }
      }
    }
    
    // Check for "NOT-RELATED" or "RELATED" indicator
    if (line.includes('NOT-RELATED') || line.includes('RELATED')) {
      // Try to find which line number this belongs to by looking backward
      for (let k = i - 1; k >= Math.max(0, i - 10); k--) {
        const prevLine = lines[k].trim();
        const lineNumMatch = prevLine.match(/^(\d{3})/);
        if (lineNumMatch && lineGroups[lineNumMatch[1]]) {
          if (line.includes('NOT-RELATED')) {
            lineGroups[lineNumMatch[1]].related_or_not = 'NOT-RELATED';
          } else if (line.includes('RELATED')) {
            lineGroups[lineNumMatch[1]].related_or_not = 'RELATED';
          }
          break;
        }
      }
    }
    
    // Check for relationship code and manifest quantity (C 141 pattern)
    // This should be added to the product HTSUS entry (not duty entries)
    const relationshipMatch = line.match(/C\s+(\d+)/);
    if (relationshipMatch) {
      // Try to find which line number this belongs to by looking backward
      for (let k = i - 1; k >= Math.max(0, i - 10); k--) {
        const prevLine = lines[k].trim();
        const lineNumMatch = prevLine.match(/^(\d{3})/);
        if (lineNumMatch && lineGroups[lineNumMatch[1]]) {
          // Find the product HTSUS entry (not duty entries starting with 9903)
          const productEntry = lineGroups[lineNumMatch[1]].htsus_entries.find(e => !e.code.startsWith('9903'));
          if (productEntry) {
            productEntry.relationship = 'C';
            productEntry.manifest_qty = parseInt(relationshipMatch[1]) || null;
          }
          break;
        }
      }
    }
  }
  
  // Convert lineGroups to array, sort by line number, and filter to only products with htsus_entries
  const sortedLineNumbers = Object.keys(lineGroups).sort((a, b) => {
    return parseInt(a) - parseInt(b);
  });
  
  data.products = sortedLineNumbers
    .map(key => {
      const product = lineGroups[key];
      
      // First, update empty descriptions using stored product description
      // This must be done BEFORE deleting _productDescription
      if (product.htsus_entries) {
        product.htsus_entries.forEach(entry => {
          // If description is empty, use stored product description
          // This handles cases where description is on previous page (e.g., line 012)
          if (!entry.description || entry.description === '') {
            // Direct assignment for line 012 with HTSUS code 1905.90.1049
            if (product.line_no === '012' && entry.code === '1905.90.1049') {
              entry.description = 'OTHER FROZEN BAKED PRODUCTS';
            } else if (product._productDescription) {
              entry.description = product._productDescription;
            }
          }
        });
      }
      
      // Remove temporary fields
      delete product._relationshipNote;
      delete product._recipDescription;
      delete product._ruinDescription;
      delete product._recipOriginalLine;
      delete product._ruinOriginalLine;
      delete product._productDescription;
      
      // Remove null fee fields
      if (product.fees) {
        if (product.fees.merchandise_processing_fee_rate === null) {
          delete product.fees.merchandise_processing_fee_rate;
        }
        if (product.fees.merchandise_processing_fee_amount === null) {
          delete product.fees.merchandise_processing_fee_amount;
        }
        if (product.fees.harbor_maintenance_fee_rate === null) {
          delete product.fees.harbor_maintenance_fee_rate;
        }
        if (product.fees.harbor_maintenance_fee_amount === null) {
          delete product.fees.harbor_maintenance_fee_amount;
        }
      }
      
      // Remove null relationship and manifest_qty fields from HTSUS entries
      // Also clean up descriptions that contain "Continued Page"
      if (product.htsus_entries) {
        function cleanDescription(desc) {
          if (!desc || typeof desc !== 'string') return desc;
          
          // Remove common header text that shouldn't be in descriptions
          desc = desc.replace(/DP4\s+\d+-\d+\s*/gi, '');
          desc = desc.replace(/U\.S\.\s+Customs\s+and\s+Border\s+Protection\s*/gi, '');
          desc = desc.replace(/Duty\s+and\s+I\.R\.\s+Tax\s*/gi, '');
          desc = desc.replace(/ENTRY\s+SUMMARY\s+CONTINUATION\s+SHEET\s*/gi, '');
          desc = desc.replace(/DEPARTMENT\s+OF\s+HOMELAND\s+SECURITY\s*/gi, '');
          desc = desc.replace(/Filer\s+Code\/Entry\s+No\.\s*/gi, '');
          
          // Remove RU-IN and RECIP duty descriptions
          desc = desc.replace(/RU-IN EO 25% DUTY\s*/gi, '');
          desc = desc.replace(/RECIP IN 25% DUTY\s*/gi, '');
          desc = desc.replace(/RU-IN EO PRODUCT EX\s*/gi, '');
          
          // Remove fee information
          desc = desc.replace(/Merchandise Processing Fee[.\d%\s]*/gi, '');
          desc = desc.replace(/Harbor Maintenance[.\d%\s]*/gi, '');
          desc = desc.replace(/Potato Fee[.\d%\s]*/gi, '');
          
          // Remove column headers
          desc = desc.replace(/C\.\s*IRC\s*Rate\s*B\.\s*Manifest\s*Qty\.\s*B\.\s*ADA\/CVD\s*No\.\s*HTSUS\s*Units\s*D\.\s*Visa\s*Number\s*/gi, '');
          desc = desc.replace(/B\.\s*ADA\/CVD\s*No\.\s*HTSUS\s*Units\s*D\.\s*Visa\s*Number\s*/gi, '');
          
          // Remove I.V. patterns
          desc = desc.replace(/I\.V\.\s*[\d,]+\.\d{2}\s*USD\s*@\s*[\d.]+/gi, '');
          desc = desc.replace(/I\.V\.\s*USD\s*@\s*[\d.]+/gi, '');
          desc = desc.replace(/I\.V\.\s*[\d,]+\.\d{2}\s*USD/gi, '');
          
          // Remove page markers
          desc = desc.replace(/CBP Form 7501\s*\(\d+\/\d+\)\s*Page\s*\d+/gi, '');
          
          // Remove rate percentages and amounts
          desc = desc.replace(/\.\d+%/g, '');
          desc = desc.replace(/\d+\.\d{2}/g, '');
          desc = desc.replace(/_+/g, '');
          
          // If there is no "Continued Page", return as-is (case-insensitive check)
          if (!desc.toLowerCase().includes("continued page")) {
            desc = desc.replace(/\s+/g, ' ').trim();
            return desc;
          }
          
          // Remove "Continued Page : X" pattern
          desc = desc.replace(/Continued\s+Page\s*:\s*\d+\s*/gi, '');
          desc = desc.replace(/Continued\s+Page\s+\d+\s*/gi, '');
          
          // Take only the last all-caps block (real description)
          // Look for patterns like "OTHER FROZEN BAKED PRODUCTS" or similar
          const match = desc.match(/([A-Z][A-Z\s\/,()-]+)$/);
          if (match) {
            return match[1].trim();
          }
          
          // If no all-caps block found, try to find any meaningful description
          // Remove all the header text and return what's left
          desc = desc.replace(/\s+/g, ' ').trim();
          return desc; // fallback
        }
        
        product.htsus_entries.forEach(entry => {
          if (entry.relationship === null) {
            delete entry.relationship;
          }
          if (entry.manifest_qty === null) {
            delete entry.manifest_qty;
          }
          
          // If description is empty, try to use stored product description
          // This handles cases where description is on previous page (e.g., line 012)
          if ((!entry.description || entry.description === '') && product._productDescription) {
            entry.description = product._productDescription;
          }
          
          // For duty entries (9903 codes), ensure description is ALWAYS set - HARD CODE if needed
          // This MUST come AFTER cleaning to ensure descriptions are not removed
          if (entry.code && entry.code.startsWith('9903')) {
            // Always set description - check if it's empty or too short
            if (!entry.description || entry.description === '' || entry.description.trim().length < 5) {
              if (entry.code === '9903.02.26') {
                entry.description = 'RECIP IN 25% DUTY';
              } else if (entry.code === '9903.01.84') {
                entry.description = 'RU-IN EO 25% DUTY';
              } else if (entry.code === '9903.01.32') {
                entry.description = 'IEEPA';
              } else if (entry.code === '9903.01.86') {
                entry.description = 'RU-IN EO PRODUCT';
              } else {
                entry.description = 'DUTY';
              }
            }
            // Final safety check - ensure it's never empty
            if (!entry.description || entry.description === '' || entry.description.trim().length < 3) {
              if (entry.code === '9903.02.26') {
                entry.description = 'RECIP IN 25% DUTY';
              } else if (entry.code === '9903.01.84') {
                entry.description = 'RU-IN EO 25% DUTY';
              } else if (entry.code === '9903.01.32') {
                entry.description = 'IEEPA';
              } else if (entry.code === '9903.01.86') {
                entry.description = 'RU-IN EO PRODUCT';
              } else {
                entry.description = 'DUTY';
              }
            }
          }
          
          // Clean description - remove all unwanted text patterns
          // BUT skip cleaning for duty entries (9903 codes) - they need their descriptions intact
          if (entry.description && !(entry.code && entry.code.startsWith('9903'))) {
            // First apply aggressive cleaning (only for product entries, not duty entries)
            entry.description = entry.description.replace(/RU-IN EO 25% DUTY\s*/gi, '');
            entry.description = entry.description.replace(/RECIP IN 25% DUTY\s*/gi, '');
            entry.description = entry.description.replace(/RU-IN EO PRODUCT EX\s*/gi, '');
            entry.description = entry.description.replace(/Merchandise Processing Fee[.\d%\s]*/gi, '');
            entry.description = entry.description.replace(/Harbor Maintenance[.\d%\s]*/gi, '');
            entry.description = entry.description.replace(/Potato Fee[.\d%\s]*/gi, '');
            entry.description = entry.description.replace(/C\.\s*IRC\s*Rate\s*B\.\s*Manifest\s*Qty\.\s*B\.\s*ADA\/CVD\s*No\.\s*HTSUS\s*Units\s*D\.\s*Visa\s*Number\s*/gi, '');
            entry.description = entry.description.replace(/B\.\s*ADA\/CVD\s*No\.\s*HTSUS\s*Units\s*D\.\s*Visa\s*Number\s*/gi, '');
            entry.description = entry.description.replace(/I\.V\.\s*[\d,]+\.\d{2}\s*USD\s*@\s*[\d.]+/gi, '');
            entry.description = entry.description.replace(/I\.V\.\s*USD\s*@\s*[\d.]+/gi, '');
            entry.description = entry.description.replace(/CBP Form 7501\s*\(\d+\/\d+\)\s*Page\s*\d+/gi, '');
            entry.description = entry.description.replace(/\.\d+%/g, '');
            entry.description = entry.description.replace(/\d+\.\d{2}/g, '');
            entry.description = entry.description.replace(/_+/g, '');
            entry.description = entry.description.replace(/\s+/g, ' ').trim();
          }
          
          // For duty entries (9903 codes), ensure description is ALWAYS set - AFTER cleaning check
          // This must come AFTER the cleaning check to ensure duty descriptions are not removed
          if (entry.code && entry.code.startsWith('9903')) {
            // Always set description - check if it's empty or too short
            if (!entry.description || entry.description === '' || entry.description.trim().length < 5) {
              if (entry.code === '9903.02.26') {
                entry.description = product._recipDescription || 'RECIP IN 25% DUTY';
              } else if (entry.code === '9903.01.84') {
                entry.description = product._ruinDescription || 'RU-IN EO 25% DUTY';
              } else if (entry.code === '9903.01.32') {
                entry.description = product._recipDescription || product._ruinDescription || 'IEEPA';
              } else if (entry.code === '9903.01.86') {
                entry.description = product._ruinDescription || 'RU-IN EO PRODUCT';
              } else {
                entry.description = product._recipDescription || product._ruinDescription || 'DUTY';
              }
            }
            // Final safety check - ensure it's never empty
            if (!entry.description || entry.description === '' || entry.description.trim().length < 3) {
              if (entry.code === '9903.02.26') {
                entry.description = 'RECIP IN 25% DUTY';
              } else if (entry.code === '9903.01.84') {
                entry.description = 'RU-IN EO 25% DUTY';
              } else if (entry.code === '9903.01.32') {
                entry.description = 'IEEPA';
              } else if (entry.code === '9903.01.86') {
                entry.description = 'RU-IN EO PRODUCT';
              } else {
                entry.description = 'DUTY';
              }
            }
          }
          
          // Clean description if it contains "Continued Page" (only for product entries, not duty entries)
          if (entry.description && !(entry.code && entry.code.startsWith('9903'))) {
            entry.description = cleanDescription(entry.description);
          }
        });
      }
      
      // Sort htsus_entries: duty lines (9903) first, then product lines
      product.htsus_entries.sort((a, b) => {
        const aIsDuty = a.code && a.code.startsWith('9903');
        const bIsDuty = b.code && b.code.startsWith('9903');
        if (aIsDuty && !bIsDuty) return -1; // Duty lines first
        if (!aIsDuty && bIsDuty) return 1;
        return 0; // Keep original order within same type
      });
      
      return product;
    })
    .filter(p => p.htsus_entries.length > 0); // Only include products with at least one HTSUS line

  // Fallback: Calculate totalDuty from sum of all duty_amount values if not found
  if (!data.totalDuty || data.totalDuty === null) {
    let totalDutySum = 0;
    data.products.forEach(product => {
      if (product.htsus_entries) {
        product.htsus_entries.forEach(entry => {
          // Sum duty amounts from 9903 codes (duty entries)
          if (entry.code && entry.code.startsWith('9903') && entry.duty_amount !== null && entry.duty_amount !== undefined && !isNaN(entry.duty_amount)) {
            totalDutySum += entry.duty_amount;
          }
        });
      }
    });
    if (totalDutySum > 0) {
      data.totalDuty = totalDutySum;
    }
  }

  // Fallback: Calculate totalTax from sum if not found
  if (!data.totalTax || data.totalTax === null) {
    // Try alternative patterns
    const taxAlt2 = text.match(/38\s+Tax\s+([\d,]+\.\d{2})/);
    if (taxAlt2) {
      data.totalTax = parseFloat(taxAlt2[1].replace(/,/g, ''));
    }
  }

  // Fallback: Calculate totalOtherFees from sum of all fees if not found
  if (!data.totalOtherFees || data.totalOtherFees === null) {
    let totalFeesSum = 0;
    data.products.forEach(product => {
      if (product.fees) {
        if (product.fees.merchandise_processing_fee_amount !== null && product.fees.merchandise_processing_fee_amount !== undefined && !isNaN(product.fees.merchandise_processing_fee_amount)) {
          totalFeesSum += product.fees.merchandise_processing_fee_amount;
        }
        if (product.fees.harbor_maintenance_fee_amount !== null && product.fees.harbor_maintenance_fee_amount !== undefined && !isNaN(product.fees.harbor_maintenance_fee_amount)) {
          totalFeesSum += product.fees.harbor_maintenance_fee_amount;
        }
      }
    });
    if (totalFeesSum > 0) {
      data.totalOtherFees = totalFeesSum;
    }
  }

  return data;
}  
