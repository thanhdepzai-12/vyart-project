<?php

namespace App\Services\AdminDashboard;

/**
 * Pure-PHP standards-compliant Office Open XML (.xlsx) workbook generator.
 * Uses PKZIP STORE method (no ext-zip or external Composer dependency required),
 * preserves numeric types for VND amounts, and neutralizes spreadsheet formula injection.
 */
class XlsxWorkbookWriter
{
    /**
     * @param  array<int, array{name: string, columns: array<int, array{key: string, label: string}>, rows: array<int, array<string, mixed>>}>  $sheets
     */
    public function build(array $sheets): string
    {
        $sheetList = $sheets !== [] ? $sheets : [
            ['name' => 'Report', 'columns' => [['key' => 'info', 'label' => 'Info']], 'rows' => []],
        ];

        $files = [];
        $files['[Content_Types].xml'] = $this->contentTypesXml(count($sheetList));
        $files['_rels/.rels'] = $this->rootRelsXml();
        $files['xl/workbook.xml'] = $this->workbookXml($sheetList);
        $files['xl/_rels/workbook.xml.rels'] = $this->workbookRelsXml(count($sheetList));
        $files['xl/styles.xml'] = $this->stylesXml();

        foreach ($sheetList as $idx => $sheet) {
            $sheetNo = $idx + 1;
            $files["xl/worksheets/sheet{$sheetNo}.xml"] = $this->worksheetXml($sheet['columns'], $sheet['rows']);
        }

        return $this->packZipStore($files);
    }

    private function contentTypesXml(int $sheetCount): string
    {
        $overrides = '';
        for ($i = 1; $i <= $sheetCount; $i++) {
            $overrides .= '<Override PartName="/xl/worksheets/sheet'.$i.'.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>';
        }

        return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            .'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
            .'<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
            .'<Default Extension="xml" ContentType="application/xml"/>'
            .'<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
            .'<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'
            .$overrides
            .'</Types>';
    }

    private function rootRelsXml(): string
    {
        return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            .'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
            .'<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>'
            .'</Relationships>';
    }

    private function workbookXml(array $sheets): string
    {
        $sheetTags = '';
        foreach ($sheets as $idx => $sheet) {
            $id = $idx + 1;
            $safeName = $this->escapeXml(mb_substr(preg_replace('/[\\\\\/?\*\[\]:]/', ' ', (string) $sheet['name']), 0, 31) ?: "Sheet{$id}");
            $sheetTags .= '<sheet name="'.$safeName.'" sheetId="'.$id.'" r:id="rId'.$id.'"/>';
        }

        return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            .'<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
            .'<sheets>'.$sheetTags.'</sheets>'
            .'</workbook>';
    }

    private function workbookRelsXml(int $sheetCount): string
    {
        $rels = '';
        for ($i = 1; $i <= $sheetCount; $i++) {
            $rels .= '<Relationship Id="rId'.$i.'" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet'.$i.'.xml"/>';
        }
        $stylesId = $sheetCount + 1;
        $rels .= '<Relationship Id="rId'.$stylesId.'" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>';

        return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            .'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
            .$rels
            .'</Relationships>';
    }

    private function stylesXml(): string
    {
        // Style 0 = regular, Style 1 = bold header with MYFCam forest/gold header tint, Style 2 = integer #,##0
        return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            .'<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
            .'<fonts count="2">'
            .'<font><sz val="11"/><name val="Segoe UI"/></font>'
            .'<font><b/><sz val="11"/><color rgb="FFD4AF37"/><name val="Segoe UI"/></font>'
            .'</fonts>'
            .'<fills count="3">'
            .'<fill><patternFill patternType="none"/></fill>'
            .'<fill><patternFill patternType="gray125"/></fill>'
            .'<fill><patternFill patternType="solid"><fgColor rgb="FF0E1C15"/><bgColor indexed="64"/></patternFill></fill>'
            .'</fills>'
            .'<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>'
            .'<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'
            .'<cellXfs count="3">'
            .'<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'
            .'<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>'
            .'<xf numFmtId="3" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>'
            .'</cellXfs>'
            .'</styleSheet>';
    }

    private function worksheetXml(array $columns, array $rows): string
    {
        $xmlRows = '';

        // Header row (Row 1)
        $headerCells = '';
        foreach ($columns as $colIdx => $col) {
            $ref = $this->colLetter($colIdx).'1';
            $label = $this->escapeXml($this->sanitizeText((string) $col['label']));
            $headerCells .= '<c r="'.$ref.'" t="inlineStr" s="1"><is><t>'.$label.'</t></is></c>';
        }
        $xmlRows .= '<row r="1">'.$headerCells.'</row>';

        // Data rows
        foreach ($rows as $rowIdx => $row) {
            $rowNum = $rowIdx + 2;
            $cells = '';
            foreach ($columns as $colIdx => $col) {
                $ref = $this->colLetter($colIdx).$rowNum;
                $val = $row[$col['key']] ?? '';
                if (is_int($val) || is_float($val)) {
                    $cells .= '<c r="'.$ref.'" s="2"><v>'.$val.'</v></c>';
                } else {
                    $safe = $this->escapeXml($this->sanitizeText((string) $val));
                    $cells .= '<c r="'.$ref.'" t="inlineStr"><is><t>'.$safe.'</t></is></c>';
                }
            }
            $xmlRows .= '<row r="'.$rowNum.'">'.$cells.'</row>';
        }

        return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            .'<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
            .'<sheetData>'.$xmlRows.'</sheetData>'
            .'</worksheet>';
    }

    private function colLetter(int $index): string
    {
        $letter = '';
        $n = $index + 1;
        while ($n > 0) {
            $rem = ($n - 1) % 26;
            $letter = chr(65 + $rem).$letter;
            $n = intdiv($n - 1, 26);
        }

        return $letter;
    }

    private function sanitizeText(string $value): string
    {
        if ($value !== '' && in_array($value[0], ['=', '+', '-', '@', "\t", "\r"], true)) {
            return "'".$value;
        }

        return $value;
    }

    private function escapeXml(string $value): string
    {
        return htmlspecialchars($value, ENT_XML1 | ENT_QUOTES, 'UTF-8');
    }

    /**
     * Pack associative array [filename => binaryContent] into a valid PKZIP archive (STORE method 0).
     */
    private function packZipStore(array $files): string
    {
        $localData = '';
        $centralDir = '';
        $offset = 0;
        $count = 0;

        foreach ($files as $name => $content) {
            $nameBytes = str_replace('\\', '/', (string) $name);
            $nameLen = strlen($nameBytes);
            $dataLen = strlen($content);
            $crc = crc32($content) & 0xFFFFFFFF;

            $localHeader = pack(
                'VvvvvvVVVvv',
                0x04034B50, // Local file header signature
                20,         // Version needed
                0,          // Flags
                0,          // Compression method: 0 = STORE
                0,          // Mod time
                0,          // Mod date
                $crc,
                $dataLen,
                $dataLen,
                $nameLen,
                0,
            );

            $localData .= $localHeader.$nameBytes.$content;

            $centralDir .= pack(
                'VvvvvvvVVVvvvvvVV',
                0x02014B50, // Central directory header signature
                20,         // Version made by
                20,         // Version needed
                0,          // Flags
                0,          // Compression method
                0,          // Mod time
                0,          // Mod date
                $crc,
                $dataLen,
                $dataLen,
                $nameLen,
                0,
                0,
                0,
                0,
                0,
                $offset,
            ).$nameBytes;

            $offset += strlen($localHeader) + $nameLen + $dataLen;
            $count++;
        }

        $centralLen = strlen($centralDir);
        $endOfCentral = pack(
            'VvvvvVVv',
            0x06054B50,
            0,
            0,
            $count,
            $count,
            $centralLen,
            $offset,
            0,
        );

        return $localData.$centralDir.$endOfCentral;
    }
}
