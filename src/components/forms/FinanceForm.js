/**
 * Finance form fields – used inside Drawer (add/edit).
 */
import React, { useMemo } from 'react';
import { Form, InputNumber, Select, DatePicker, Button, AutoComplete, Typography } from 'antd';
import { useMembers } from '../../hooks/useMembers';

const { Text, Link } = Typography;

/**
 * Opisi koji se ponavljaju. Komora je 02.12.2026. trazila da opis ne bude
 * "saren" — u evidenciji su se zatekli "Članarine", "Članatina" i prazan
 * opis, svi iz rucnog unosa (automatski obracun uvijek pise "Članarina").
 * Ponudjeni su kao izbor, ali polje ostaje slobodno: Komora u opis upisuje
 * i biljeske ("trebalo biti početno stanje +10").
 */
export const STANDARDNI_OPISI = ['Članarina', 'Uplata', 'Početno stanje'];

const OPIS_CLANARINA = 'Članarina';

/** Bez kvacica i malim slovima, da "Članarine" i "clanarine" budu isto. */
function uprosti(vrijednost) {
  return String(vrijednost || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();
}

/**
 * Da li opis lici na clanarinu a nije tacno "Članarina".
 * Duzi tekst se ne dira — to je biljeska, ne omaska ("Članarina za 2026.g").
 */
export function liciNaClanarinu(vrijednost) {
  const tekst = String(vrijednost || '').trim();
  if (!tekst || tekst === OPIS_CLANARINA) return false;
  const prosto = uprosti(tekst);
  return prosto.startsWith('clan') && prosto.length <= 14;
}

export default function FinanceForm({
  form,
  onFinish,
  loading,
  submitLabel = 'Sačuvaj',
  cancelLabel = 'Odustani',
  onCancel,
}) {
  const { data: members = [] } = useMembers();
  const opis = Form.useWatch('description', form);

  const memberOptions = useMemo(() => {
    if (!Array.isArray(members)) return [];
    return members.map((m) => ({
      value: m.id,
      label: `${m.name || ''} ${m.surname || ''}`.trim() || `Član #${m.id}`,
    }));
  }, [members]);

  const opisOptions = useMemo(
    () => STANDARDNI_OPISI.map((o) => ({ value: o })),
    []
  );

  const ponudiIspravku = liciNaClanarinu(opis);

  return (
    <Form form={form} layout="vertical" onFinish={onFinish} autoComplete="off">
      <Form.Item name="member_id" label="Član" rules={[{ required: true, message: 'Izaberite člana' }]}>
        <Select
          options={memberOptions}
          placeholder="Izaberite člana"
          showSearch
          optionFilterProp="label"
        />
      </Form.Item>
      <Form.Item name="date" label="Datum" rules={[{ required: true, message: 'Unesite datum' }]}>
        <DatePicker format="DD.MM.YYYY" style={{ width: '100%' }} placeholder="Izaberite datum" />
      </Form.Item>
      <Form.Item name="duguje" label="Duguje">
        <InputNumber
          min={0}
          step={0.01}
          precision={2}
          style={{ width: '100%' }}
          placeholder="0.00"
          addonAfter="€"
        />
      </Form.Item>
      <Form.Item name="potrazuje" label="Potražuje">
        <InputNumber
          min={0}
          step={0.01}
          precision={2}
          style={{ width: '100%' }}
          placeholder="0.00"
          addonAfter="€"
        />
      </Form.Item>
      <Form.Item
        name="description"
        label="Opis"
        rules={[{ max: 512, message: 'Opis može imati najviše 512 znakova' }]}
        extra={
          ponudiIspravku ? (
            <Text type="warning">
              Mislite na „{OPIS_CLANARINA}"?{' '}
              <Link onClick={() => form.setFieldsValue({ description: OPIS_CLANARINA })}>
                Ispravi
              </Link>
            </Text>
          ) : (
            'Za članarinu uvijek „Članarina" — izaberite iz liste da opis ostane jednak u cijeloj evidenciji.'
          )
        }
      >
        {/* Bez <Input> djeteta: AutoComplete sam kontrolise svoj unos, pa
            maxLength na djetetu ne bi radio — duzinu cuva pravilo iznad. */}
        <AutoComplete
          options={opisOptions}
          placeholder="Opis stavke"
          filterOption={(unos, opcija) => uprosti(opcija.value).includes(uprosti(unos))}
        />
      </Form.Item>
      <Form.Item style={{ marginBottom: 0 }}>
        <Button type="primary" htmlType="submit" loading={loading} style={{ marginRight: 8 }}>
          {submitLabel}
        </Button>
        {onCancel && <Button onClick={onCancel}>{cancelLabel}</Button>}
      </Form.Item>
    </Form>
  );
}
