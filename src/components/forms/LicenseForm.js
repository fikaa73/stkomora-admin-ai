/**
 * Forma zapisa o licenci — koristi se u istorijatu na kartici člana i na
 * stranici „Pregled licenci".
 *
 * Vrsta radnje odlučuje šta se dešava sa sedmogodišnjim licencnim periodom:
 * produženje ga nasljeđuje, prvo izdavanje i obnavljanje počinju novi. Polje
 * „Početak perioda" se ostavlja prazno kad treba automatski obračun; upisana
 * vrijednost se poslije ne pregazi (Komora je tražila ručnu korekciju,
 * naročito kod doktora koji su sa privremene prešli na stalnu licencu).
 */
import React, { useMemo } from 'react';
import dayjs from 'dayjs';
import { Form, Input, Select, DatePicker, Button, Upload, Alert, AutoComplete, Typography } from 'antd';
import { UploadOutlined } from '@ant-design/icons';
import { useMembers } from '../../hooks/useMembers';
import {
  LICENSE_ACTION,
  LICENSE_ACTION_OPTIONS,
  LICENSE_KIND_OPTIONS,
  LICENSE_PERIOD_YEARS,
  LICENSE_TYPE,
  LICENSE_TYPE_OPTIONS,
  formatLicenseDate,
} from '../../core/constants/license';

const { Text } = Typography;

export default function LicenseForm({
  form,
  onFinish,
  loading,
  submitLabel = 'Sačuvaj',
  cancelLabel = 'Odustani',
  onCancel,
  /** Kad se forma otvara sa kartice člana, doktor je već poznat. */
  memberLocked = false,
  /** Period važeće licence — prikazuje se kao objašnjenje kod produženja. */
  previousPeriodStart = null,
}) {
  const { data: members = [] } = useMembers();

  const memberOptions = useMemo(() => {
    if (!Array.isArray(members)) return [];
    return members.map((m) => ({
      value: m.id,
      label: `${m.name || ''} ${m.surname || ''}`.trim() || `Član #${m.id}`,
    }));
  }, [members]);

  const action = Form.useWatch('action', form) || LICENSE_ACTION.issue;
  const type = Form.useWatch('type', form);
  const expiresAt = Form.useWatch('expires_at', form);
  const issuedAt = Form.useWatch('issued_at', form);
  const periodStart = Form.useWatch('period_start', form);

  /** Šta će server upisati kao početak perioda ako polje ostane prazno. */
  const objasnjenjePerioda = useMemo(() => {
    if (periodStart) {
      const kraj = dayjs(periodStart).add(LICENSE_PERIOD_YEARS, 'year');
      return `Period traje do ${kraj.format('DD.MM.YYYY')}. Ručno upisan datum se ne mijenja automatskim obračunom.`;
    }
    if (action === LICENSE_ACTION.extension) {
      return previousPeriodStart
        ? `Produženje ostaje u istom periodu — od ${formatLicenseDate(previousPeriodStart)} do ${dayjs(previousPeriodStart)
            .add(LICENSE_PERIOD_YEARS, 'year')
            .format('DD.MM.YYYY')}.`
        : 'Produženje nasljeđuje period važeće licence. Važeća licenca nema upisan period, pa će biti obračunat iz datuma.';
    }
    if (issuedAt) {
      const kraj = dayjs(issuedAt).add(LICENSE_PERIOD_YEARS, 'year');
      return `Novi period počinje datumom izdavanja — do ${kraj.format('DD.MM.YYYY')}.`;
    }
    if (type === LICENSE_TYPE.permanent && expiresAt) {
      const pocetak = dayjs(expiresAt).subtract(LICENSE_PERIOD_YEARS, 'year');
      return `Bez datuma izdavanja period se računa unazad od isteka — od ${pocetak.format('DD.MM.YYYY')}.`;
    }
    if (type === LICENSE_TYPE.temporary) {
      return 'Privremena licenca se vezuje za trajanje boravka, pa period ostaje prazan dok se ne unese ručno.';
    }
    return 'Ostavite prazno za automatski obračun iz datuma izdavanja, odnosno isteka.';
  }, [periodStart, action, previousPeriodStart, issuedAt, type, expiresAt]);

  return (
    <Form form={form} layout="vertical" onFinish={onFinish} autoComplete="off">
      {!memberLocked && (
        <Form.Item
          name="user_id"
          label="Stomatolog (član)"
          rules={[{ required: true, message: 'Izaberite stomatologa' }]}
        >
          <Select options={memberOptions} placeholder="Izaberite stomatologa" showSearch optionFilterProp="label" />
        </Form.Item>
      )}

      <Form.Item
        name="action"
        label="Radnja"
        rules={[{ required: true, message: 'Izaberite radnju' }]}
        extra={LICENSE_ACTION_OPTIONS.find((o) => o.value === action)?.hint}
      >
        <Select
          options={LICENSE_ACTION_OPTIONS.map((o) => ({ value: o.value, label: o.label }))}
          placeholder="Prvo izdavanje, produženje ili obnavljanje"
        />
      </Form.Item>

      <Form.Item
        name="license_number"
        label="Broj licence"
        rules={[{ required: true, message: 'Broj licence je obavezan' }]}
      >
        <Input placeholder="npr. 586 ili 048PL" />
      </Form.Item>

      {/* Faksimil je ZASEBNA serija brojeva, ne izvodi se iz licence (licenca
          001 ima faksimil „100 001", licenca 002 ima „240 498"). Opciono je —
          stariji zapisi su uneseni prije nego sto je polje postojalo. */}
      <Form.Item
        name="faksimil_number"
        label="Broj faksimila"
        rules={[{ max: 64, message: 'Broj faksimila može imati najviše 64 znaka' }]}
        extra="Opciono. Kad je ovo najnoviji zapis, broj se prepisuje i na karticu člana."
      >
        <Input placeholder="npr. 240 498" allowClear />
      </Form.Item>

      <Form.Item name="type" label="Vrsta licence" rules={[{ required: true, message: 'Izaberite vrstu' }]}>
        <Select options={LICENSE_TYPE_OPTIONS} placeholder="Stalna ili privremena" />
      </Form.Item>

      <Form.Item name="kind" label="Bliža oznaka (opciono)">
        <AutoComplete options={LICENSE_KIND_OPTIONS} placeholder="npr. konsultantska" allowClear />
      </Form.Item>

      <Form.Item name="issued_at" label="Početak važenja">
        <DatePicker format="DD.MM.YYYY" style={{ width: '100%' }} placeholder="Datum izdavanja" />
      </Form.Item>

      <Form.Item name="expires_at" label="Istek važenja">
        <DatePicker format="DD.MM.YYYY" style={{ width: '100%' }} placeholder="Datum do kojeg licenca važi" />
      </Form.Item>

      <Form.Item name="period_start" label="Početak sedmogodišnjeg perioda" extra={objasnjenjePerioda}>
        <DatePicker format="DD.MM.YYYY" style={{ width: '100%' }} placeholder="Prazno = automatski obračun" />
      </Form.Item>

      <Form.Item name="note" label="Napomena (interno)">
        <Input.TextArea rows={2} maxLength={500} placeholder="Službena bilješka — ne vidi je doktor" />
      </Form.Item>

      <Form.Item
        name="document"
        label="PDF licence"
        valuePropName="fileList"
        getValueFromEvent={(e) => (Array.isArray(e) ? e : e && e.fileList)}
        extra="Dokument vidi samo osoblje Komore i doktor na kog se licenca odnosi."
      >
        <Upload
          beforeUpload={() => false}
          maxCount={1}
          accept="application/pdf"
          listType="text"
        >
          <Button icon={<UploadOutlined />}>Izaberi PDF</Button>
        </Upload>
      </Form.Item>

      {memberLocked && action === LICENSE_ACTION.renewal && (
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 16 }}
          message="Obnavljanje počinje novi sedmogodišnji period"
          description="Prethodni zapisi ostaju u istorijatu. Ako je ovo u stvari produženje unutar istog perioda, izaberite „Produženje”."
        />
      )}

      <Form.Item style={{ marginBottom: 0 }}>
        <Button type="primary" htmlType="submit" loading={loading} style={{ marginRight: 8 }}>
          {submitLabel}
        </Button>
        {onCancel && <Button onClick={onCancel}>{cancelLabel}</Button>}
      </Form.Item>
      <Text type="secondary" style={{ fontSize: 12 }}>
        Pogrešno evidentiran zapis se ne briše — stornira se, uz razlog, da istorijat ostane potpun.
      </Text>
    </Form>
  );
}
