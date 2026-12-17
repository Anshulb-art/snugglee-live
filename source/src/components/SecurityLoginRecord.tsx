import React, {memo} from 'react';
import {StyleSheet, Text, View} from 'react-native';
import {LoginRecord} from '../services/accountSupport';
import {useScreenStyles} from './ScreenKit';

function displayTime(value: string | null): string {
  if (!value) return 'Not recorded';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Not recorded' : date.toLocaleString();
}

const Detail = ({label, value}: {label: string; value?: string | null}) => {
  const ui = useScreenStyles();
  return <View style={styles.row}>
    <Text style={[ui.text, styles.label]}>{label}</Text>
    <Text selectable style={[ui.text, styles.value]}>{value || 'Not available'}</Text>
  </View>;
};

export const SecurityLoginRecord = memo(function SecurityLoginRecord({record}: {record: LoginRecord}) {
  const ui = useScreenStyles();
  const manufacturer = [record.manufacturer, record.brand]
    .filter((value, index, values) => value && values.indexOf(value) === index).join(' · ');
  return <View style={styles.record}>
    <Text style={ui.heading}>{record.model_name || 'Device model unavailable'}</Text>
    <Text style={[ui.text, styles.timestamp]}>Signed in: {displayTime(record.logged_at)}</Text>
    <Detail label="Signed out" value={record.signed_out_at ? displayTime(record.signed_out_at) : 'Not recorded'}/>
    {record.sign_out_scope ? <Detail label="Sign-out scope" value="All devices"/> : null}
    <Detail label="Platform" value={record.platform}/>
    <Detail label="Manufacturer" value={manufacturer}/>
    <Detail label="Model identifier" value={record.model_id}/>
    <Detail label="Operating system" value={[record.os_name, record.os_version].filter(Boolean).join(' ')}/>
    <Detail label="App version" value={[record.app_version, record.app_build && `Build ${record.app_build}`].filter(Boolean).join(' · ')}/>
    <Detail label="App identifier" value={record.application_id}/>
    <Detail label="Device type" value={[record.device_type, record.is_physical == null ? null : record.is_physical ? 'Physical device' : 'Simulator / emulator'].filter(Boolean).join(' · ')}/>
    <Detail label="Connection IP" value={record.ip_address}/>
    <Detail label="IP source" value={record.ip_source === 'auth_session' ? 'Authentication service' : record.ip_source === 'gateway_forwarded' ? 'Connection gateway' : 'Unavailable'}/>
    <Detail label="App user agent" value={record.user_agent}/>
    <Detail label="HTTP user agent" value={record.request_user_agent}/>
  </View>;
});

const styles = StyleSheet.create({
  record: {paddingVertical: 14, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: 'rgba(128,128,128,0.25)'},
  timestamp: {fontSize: 12, opacity: 0.7, marginBottom: 10},
  row: {paddingVertical: 4},
  label: {fontSize: 11, opacity: 0.65},
  value: {fontSize: 13, lineHeight: 19},
});
