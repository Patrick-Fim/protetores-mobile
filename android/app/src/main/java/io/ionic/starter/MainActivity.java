package io.ionic.starter;

import android.os.Bundle;
import android.webkit.WebSettings;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    // Fonte do sistema muito grande deixava o app "estourado" em alguns celulares
    // (nomes cortados, balão do chat em cima das abas). Respeita o aumento até 110%.
    private static final int ZOOM_MAXIMO_TEXTO = 110;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        limitarZoomDoTexto();
    }

    @Override
    public void onResume() {
        super.onResume();
        // A pessoa pode mudar o tamanho da fonte com o app aberto.
        limitarZoomDoTexto();
    }

    private void limitarZoomDoTexto() {
        if (getBridge() == null || getBridge().getWebView() == null) return;
        WebSettings ajustes = getBridge().getWebView().getSettings();
        float escalaDoSistema = getResources().getConfiguration().fontScale;
        int zoom = Math.round(escalaDoSistema * 100);
        ajustes.setTextZoom(Math.max(85, Math.min(zoom, ZOOM_MAXIMO_TEXTO)));
    }
}
